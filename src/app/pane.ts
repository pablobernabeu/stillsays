/** One side of the tool: a text that is typed, pasted or read from a file, and its language. */

import type { Evidence, LangCode, Mode } from '../engine/types.ts';
import { readInBackground, troubleOf } from './background-client.ts';
import type { FileRead, Source } from './background-protocol.ts';
import { el, unsaved } from './dom.ts';
import { likelyLanguage } from './guess.ts';
import { listedLanguages, mayQuestion, OTHER_LANGUAGE, supportFor, supportLevel, type SupportLevel } from './languages.ts';
import * as say from './messages.ts';
import { languageProps } from './passage-view.ts';

interface PaneOptions {
  mode: Mode;
  side: say.Side;
  announce(text: string): void;
  /** Called after every change of text, file or language. */
  onChange(): void;
}

/** What a pane holds, in a form that can be moved to the other mode. */
export interface PaneContent {
  text: string;
  file?: OpenFile | undefined;
  lang?: LangCode | undefined;
  /** True when the user chose `lang` with this text in view. */
  vouched?: boolean;
}

interface OpenFile extends FileRead {
  name: string;
  /** The file itself, to read it again in another language. */
  source: File;
}

/** For the file field. The readers are in the worker, and they decide by what a file holds. */
const ACCEPTED_FILES = '.docx,.txt,.md,.markdown';

const GUESS_AFTER = 250;

/** Enough to tell a language. Text without spaces, such as a list of codes, takes long to read. */
const GUESS_FROM = 5000;

/** A longer text in English shows its language, so only a shorter one is taken for English without a sign. */
const SHORT = 300;

/** More paragraphs than this would make the page slow, and nobody reads them in a small frame. */
const PREVIEW = 500;

/** Whether a text is an earlier one after some changes: at least half of it stands as it did at the start or the end of the other. */
export function isEdited(before: string, now: string): boolean {
  const shorter = Math.min(before.length, now.length);
  let start = 0;
  while (start < shorter && before[start] === now[start]) start += 1;
  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === now.at(-1 - end)) end += 1;
  return 2 * (start + end) >= now.length;
}

export class Pane {
  readonly node: HTMLElement;
  readonly #options: PaneOptions;
  readonly #text: HTMLTextAreaElement;
  readonly #form: HTMLFormElement;
  readonly #language: HTMLSelectElement | undefined;
  readonly #mismatch: HTMLElement;
  readonly #support: HTMLElement;
  readonly #sheet: HTMLElement;
  readonly #picker: HTMLInputElement;
  readonly #error: HTMLElement;
  #file: OpenFile | undefined;
  #guess: LangCode | undefined;
  /** True once the user picked a language, which a guess must not undo. */
  #chosen = false;
  /** The words that were in view when the user picked a language. That choice was made for them, so it is not questioned. */
  #vouched = '';
  #evidence: Evidence | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #reading = 0;

  constructor(options: PaneOptions) {
    const { mode, side } = options;
    this.#options = options;
    const id = `${mode}-${side}`;
    this.#text = el('textarea', {
      id: `${id}-text`,
      rows: 9,
      spellcheck: 'false',
      'aria-label': say.paneText(mode, side),
      'aria-describedby': `${id}-error`,
      placeholder: say.panePlaceholder(mode, side),
      on: { input: () => this.#textChanged() },
    });
    this.#form = unsaved(this.#text);
    this.#picker = el('input', {
      type: 'file',
      accept: ACCEPTED_FILES,
      class: 'visually-hidden',
      id: `${id}-file`,
      'aria-label': say.chooseFileFor(mode, side),
      on: { change: () => this.#picked() },
    });
    this.#mismatch = el('div', { class: 'pane-mismatch', role: 'status' });
    this.#support = el('p', { class: 'pane-support', id: `${id}-support` });
    this.#error = el('p', { class: 'pane-error', id: `${id}-error`, role: 'alert' });
    this.#sheet = el('div', { class: 'pane-sheet' }, this.#form);
    this.#language =
      mode === 'translation'
        ? el('select', {
            id: `${id}-language`,
            'aria-label': say.paneLanguage(mode, side),
            'aria-describedby': `${id}-support`,
            on: { change: () => this.#languagePicked() },
          })
        : undefined;
    this.node = el(
      'section',
      { class: 'pane', 'aria-labelledby': `${id}-name` },
      el(
        'div',
        { class: 'pane-head' },
        el('h3', { id: `${id}-name` }, say.paneName(mode, side)),
        this.#language,
        this.#picker,
        el('label', { class: 'button button-quiet', for: `${id}-file` }, say.chooseFile()),
      ),
      this.#mismatch,
      this.#sheet,
      this.#error,
      this.#support,
    );
    this.#acceptDrops();
    this.#fillLanguages();
    this.#showLanguage();
  }

  get lang(): LangCode | undefined {
    if (!this.#language) return this.#guess ?? (this.isEmpty ? undefined : 'en');
    return this.#language.value || undefined;
  }

  /** True when the language is the one that the page starts with, and the text was too short to confirm it. */
  get isAssumed(): boolean {
    return !this.#chosen && this.#guess === undefined;
  }

  get isEmpty(): boolean {
    return this.#file === undefined && this.#text.value.trim() === '';
  }

  get fileName(): string | undefined {
    return this.#file?.name;
  }

  /** What is to be compared. Typed text is read in the worker. */
  source(lang: LangCode): Source {
    return this.#file ? { input: { ...this.#file.input, lang } } : { text: this.#text.value, lang };
  }

  content(): PaneContent {
    return { text: this.#text.value, file: this.#file, lang: this.#chosen ? this.lang : undefined, vouched: this.#vouched !== '' };
  }

  set(content: PaneContent): void {
    this.#reading += 1;
    this.#text.value = content.text;
    this.#file = content.file;
    this.#chosen = content.lang !== undefined;
    this.#vouched = content.vouched ? this.#words() : '';
    if (this.#language && content.lang !== undefined) this.#language.value = content.lang;
    this.#showError('');
    this.#showSheet();
    this.#guessNow();
    this.#options.onChange();
  }

  useEvidence(evidence: Evidence): void {
    this.#evidence = evidence;
    this.#fillLanguages();
    this.#showLanguage();
  }

  showError(text: string, focus = false): void {
    this.#showError(text);
    if (focus) (this.#file && this.#language ? this.#language : this.#text).focus();
  }

  focusLanguage(): void {
    this.#language?.focus();
  }

  #showError(text: string): void {
    this.#error.textContent = text;
    this.#text.setAttribute('aria-invalid', String(text !== ''));
  }

  // Language --------------------------------------------------------------------

  #fillLanguages(): void {
    const select = this.#language;
    if (!select) return;
    const chosen = select.value;
    const byName = (a: string, b: string): number => a.localeCompare(b, 'en-GB');
    const groups = new Map<SupportLevel, HTMLOptionElement[]>([['words', []], ['translation', []], ['figures', []], ['untested', []]]);
    const languages = listedLanguages(this.#evidence).map((support) => ({ support, name: say.languageOption(support.lang) }));
    for (const { support, name } of languages.sort((a, b) => byName(a.name, b.name))) {
      groups.get(supportLevel(support))?.push(el('option', { value: support.lang }, name));
    }
    groups.get('untested')?.push(el('option', { value: OTHER_LANGUAGE }, say.languageName(OTHER_LANGUAGE)));
    select.replaceChildren(
      el('option', { value: '' }, say.chooseLanguage()),
      el('option', { value: 'en' }, say.languageName('en')),
      ...[...groups].map(([level, options]) => el('optgroup', { label: say.supportGroup(level) }, ...options)),
    );
    select.value = chosen || (this.#options.side === 'original' && !this.#chosen ? 'en' : '');
  }

  #languagePicked(): void {
    this.#chosen = this.#language?.value !== '';
    this.#vouched = this.#words();
    this.#guessAgain();
    this.#showError('');
    this.#showLanguage();
    void this.#decodeAgain();
    this.#options.onChange();
  }

  /** The text in one line, so that a file stays the same text when it is edited in the field. */
  #words(): string {
    const text = this.#file ? this.#file.input.blocks.map((block) => block.text).join(' ') : this.#text.value;
    return text.replace(/\s+/g, ' ').trim();
  }

  /** Also ends the wait for a guess after typing. */
  #guessAgain(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#guess = this.#file ? this.#file.guess : likelyLanguage(this.#text.value.slice(0, GUESS_FROM));
  }

  #guessNow(): void {
    this.#guessAgain();
    const text = this.#words();
    if (this.#vouched !== '') this.#vouched = isEdited(this.#vouched, text) ? text : '';
    if (this.#language && !this.#chosen) {
      const start = this.#options.side === 'original' && text.length < SHORT ? 'en' : '';
      this.#language.value = this.#listedGuess() ?? start;
    }
    this.#showLanguage();
  }

  /** The guess as the list has it, or undefined when there is none. */
  #listedGuess(): LangCode | undefined {
    if (this.#guess === undefined) return undefined;
    const listed = [...(this.#language?.options ?? [])].some(({ value }) => value === this.#guess);
    return listed ? this.#guess : OTHER_LANGUAGE;
  }

  /** Points to a text that came after the choice and is clearly in another language. The choice stays until the user changes it. */
  #showMismatch(): void {
    const { side } = this.#options;
    const guess = this.#guess;
    const listed = this.#listedGuess();
    const chosen = this.#chosen ? this.#language?.value : undefined;
    const isOpen = chosen && guess !== undefined && this.#vouched === '';
    const message = isOpen && mayQuestion(chosen, guess, this.#words().slice(0, GUESS_FROM)) ? say.otherLanguage(side, guess, chosen) : undefined;
    // A message that still holds is left alone, or it would be read out again after every change of the text.
    if (this.#mismatch.firstElementChild?.textContent === message) return;
    this.#mismatch.replaceChildren();
    if (message === undefined) return;
    const change = (): void => {
      this.#language!.value = listed!;
      this.#languagePicked();
      this.focusLanguage();
    };
    this.#mismatch.append(
      el('p', {}, message),
      el('button', { type: 'button', class: 'button button-quiet', on: { click: change } }, say.changeLanguage(listed!)),
    );
  }

  #showLanguage(): void {
    const lang = this.lang;
    const { lang: code, dir } = lang === undefined ? { lang: undefined, dir: 'auto' } : languageProps(lang);
    this.#text.dir = this.#text.value === '' ? 'ltr' : dir;
    if (code === undefined) this.#text.removeAttribute('lang');
    else this.#text.lang = code;
    const explains = this.#language !== undefined && lang !== undefined && lang !== 'en';
    this.#support.textContent = explains ? say.languageSupport(supportFor(lang, this.#evidence)) : '';
    this.#showMismatch();
  }

  // Text ------------------------------------------------------------------------

  #textChanged(): void {
    this.#showError('');
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#guessNow();
      this.#options.onChange();
    }, GUESS_AFTER);
    this.#options.onChange();
  }

  /** Makes a guess that is still waiting, so that 'Compare' finds the language set. */
  settle(): void {
    if (this.#timer !== undefined) this.#guessNow();
  }

  // Files -------------------------------------------------------------------------

  #picked(): void {
    const file = this.#picker.files?.[0];
    // Cleared so that choosing the same file again is noticed.
    if (file) void this.#readSource(file).finally(() => (this.#picker.value = ''));
  }

  #acceptDrops(): void {
    const node = this.node;
    const over = (event: DragEvent): void => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      node.classList.add('is-target');
    };
    node.dataset['drop'] = say.dropHere();
    node.addEventListener('dragenter', over);
    node.addEventListener('dragover', over);
    node.addEventListener('dragleave', (event) => {
      if (!node.contains(event.relatedTarget as Node | null)) node.classList.remove('is-target');
    });
    node.addEventListener('drop', (event) => {
      node.classList.remove('is-target');
      const files = event.dataTransfer?.files;
      if (!files?.length) return;
      event.preventDefault();
      const extra = files.length > 1;
      void this.#readSource(files[0]!).then(() => extra && this.#showError(say.oneFileOnly()));
    });
  }

  async #readSource(source: File): Promise<void> {
    const reading = ++this.#reading;
    const isLatest = (): boolean => reading === this.#reading;
    this.#showError('');
    // Written out as well, because a very long file can take several seconds.
    this.#support.textContent = say.readingFile(source.name);
    this.#options.announce(say.readingFile(source.name));
    const chosen = (): LangCode | undefined => (this.#chosen ? this.lang : undefined);
    try {
      let lang: LangCode | undefined;
      let read: FileRead;
      // A language picked in the meantime decides about the letters of an old text file.
      do {
        lang = chosen();
        read = await readInBackground(source, lang);
        if (!isLatest()) return;
      } while (lang !== chosen());
      this.#file = { ...read, name: source.name, source };
      this.#text.value = '';
      this.#vouched = '';
      this.#showSheet();
      this.#guessNow();
      this.#options.announce(say.fileRead(source.name, read.input.blocks.length));
      this.#options.onChange();
    } catch (error) {
      if (!isLatest()) return;
      this.#showError(say.fileTrouble(troubleOf(error)));
      this.#showLanguage();
    }
  }

  /** The letters of an old text file depend on its language, so a new choice reads it again. */
  async #decodeAgain(): Promise<void> {
    const file = this.#file;
    const lang = this.lang;
    if (!file || lang === undefined || lang === file.input.lang) return;
    const read = await readInBackground(file.source, lang).catch(() => undefined);
    if (!read || this.#file?.source !== file.source || lang !== this.lang) return;
    this.#file = { ...file, ...read };
    this.#vouched = this.#words();
    this.#guessAgain();
    this.#showSheet();
  }

  /** A file is shown as it was read, and can be turned into text for corrections. */
  #showSheet(): void {
    const file = this.#file;
    if (!file) {
      this.#sheet.replaceChildren(this.#form);
      return;
    }
    const { name, input } = file;
    const { blocks, notes = [] } = input;
    this.#sheet.replaceChildren(
      el(
        'div',
        { class: 'file-head' },
        el('p', { class: 'file-name' }, el('strong', {}, name), ` ${say.fileSize(blocks.length)}`),
        el('button', { type: 'button', class: 'link-button', on: { click: () => this.#toText() } }, say.editAsText()),
        el('button', { type: 'button', class: 'link-button', on: { click: () => this.#remove() } }, say.removeFile()),
      ),
      el(
        'div',
        { class: 'file-text', tabindex: 0, role: 'region', 'aria-label': say.filePreview(name), ...languageProps(input.lang) },
        ...blocks.slice(0, PREVIEW).map(({ kind, text }) => el('p', { class: `block block-${kind}` }, text)),
      ),
      ...(blocks.length > PREVIEW ? [el('p', { class: 'file-note' }, say.previewCut(PREVIEW, blocks.length))] : []),
      ...notes.map((note) => el('p', { class: 'file-note' }, say.fileNote(note))),
    );
  }

  #toText(): void {
    this.#text.value = this.#file?.input.blocks.map(({ text }) => text).join('\n\n') ?? '';
    this.#leaveFile();
  }

  #remove(): void {
    this.#text.value = '';
    this.#chosen = false;
    this.#leaveFile();
  }

  #leaveFile(): void {
    this.#file = undefined;
    this.#showError('');
    this.#showSheet();
    this.#guessNow();
    this.#text.focus();
    this.#options.onChange();
  }
}
