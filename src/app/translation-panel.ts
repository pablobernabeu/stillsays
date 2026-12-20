/** The optional step: one button that turns the other language back into English on the device. */

import type { LangCode } from '../engine/types.ts';
import { TranslateError } from '../translate/errors.ts';
import type { LoadProgress } from '../translate/client.ts';
import { el } from './dom.ts';
import { hasModel } from './languages.ts';
import * as say from './messages.ts';

type Translation = typeof import('./translation.ts');

let loaded: Promise<Translation> | undefined;

async function translation(): Promise<Translation> {
  loaded ??= import('./translation.ts');
  try {
    return await loaded;
  } catch {
    // The next attempt fetches the file again.
    loaded = undefined;
    throw new TranslateError('offline', 'the translator did not load');
  }
}

interface TranslationJob {
  lang: LangCode;
  sentences: string[];
  /** What the English adds to the check for negatives in this language. */
  negatives: say.NegativesGain;
  /** True when the English of an earlier comparison is already under the passages. */
  isDone: boolean;
  announce(text: string): void;
  /** Refreshes the results and says what they are now. */
  onDone(english: string[]): Promise<string>;
}

export class TranslationPanel {
  readonly node = el('section', { class: 'translation', 'aria-label': say.translateButton() });
  readonly #job: TranslationJob;
  #work: AbortController | undefined;

  constructor(job: TranslationJob) {
    this.#job = job;
    if (job.isDone) this.#showDone(say.translationKept(job.lang));
    else this.#offer();
  }

  /** Stops a download or a translation whose results nobody will see. */
  close(): void {
    this.#work?.abort();
  }

  #offer(problem?: string, label = say.translateButton()): void {
    const { lang, negatives } = this.#job;
    if (!hasModel(lang)) return this.#say(say.translationUnavailable(lang));
    const text = el('p', { class: 'translation-offer' }, say.translationOffer(lang, negatives));
    const button = el('button', { type: 'button', class: 'button', on: { click: () => void this.#start() } }, label);
    this.node.replaceChildren(
      ...(problem ? [el('p', { class: 'translation-problem' }, problem)] : []),
      el('div', { class: 'translation-row' }, button, text),
    );
    void this.#addSize(text);
  }

  /** Completes the offer once the translator is there, or withdraws it where the browser cannot run one. */
  async #addSize(text: HTMLElement): Promise<void> {
    const { lang, negatives } = this.#job;
    try {
      const { translator, canTranslate, downloadSize } = await translation();
      if (!canTranslate()) return this.#say(say.browserCannotTranslate());
      const isDownloaded = await translator.isDownloaded(lang);
      text.textContent = say.translationOffer(lang, negatives, isDownloaded ? 'downloaded' : downloadSize(lang));
    } catch {
      // The button tries again, and says what went wrong.
    }
  }

  #showDone(news: string): void {
    this.node.replaceChildren(
      el('p', { class: 'translation-done', tabindex: -1 }, news),
      el('p', { class: 'translation-offer' }, say.translationCaution()),
    );
  }

  #say(text: string): void {
    this.node.replaceChildren(el('p', { class: 'translation-offer' }, text));
  }

  async #start(): Promise<void> {
    const { lang, sentences, announce, onDone } = this.#job;
    const work = new AbortController();
    this.#work = work;
    const words = el('p', { class: 'translation-words' });
    const bar = el('progress', { max: 1, value: 0, 'aria-label': say.translateButton() });
    const cancel = el('button', { type: 'button', class: 'button button-quiet', on: { click: () => work.abort() } }, say.cancelButton());
    this.node.replaceChildren(el('div', { class: 'translation-progress' }, words, bar, cancel));
    cancel.focus();

    const show = (text: string, share: number | undefined): void => {
      words.textContent = text;
      if (share === undefined) bar.removeAttribute('value');
      else bar.value = share;
    };
    // Progress is read out at its stages only, because a count for every step would never stop.
    let stage = '';
    const enter = (name: string, text: string): void => {
      if (stage !== name) announce(text);
      stage = name;
    };
    const loading = ({ phase, loadedBytes, totalBytes, fromCache }: LoadProgress): void => {
      const text =
        phase === 'start' ? say.startingModel() : fromCache && loadedBytes > 0 ? say.readingStored() : say.downloading(loadedBytes, totalBytes);
      show(text, phase === 'start' ? undefined : loadedBytes / totalBytes);
      enter(phase, text);
    };

    try {
      const { translator } = await translation();
      await translator.load(lang, loading, work.signal);
      enter('translate', say.translating(0, sentences.length));
      show(say.translating(0, sentences.length), 0);
      const english = await translator.translate(
        sentences,
        (done, total) => show(say.translating(done, total), done / total),
        work.signal,
      );
      const news = await onDone(english);
      const waiting = this.node.contains(document.activeElement);
      this.#showDone(news);
      announce(news);
      // A user who went on to read the results meanwhile is left alone.
      if (waiting) this.node.querySelector<HTMLElement>('.translation-done')?.focus();
    } catch (error) {
      if (!this.node.isConnected) return;
      const waiting = this.node.contains(document.activeElement);
      const code = error instanceof TranslateError ? error.code : 'engine';
      const problem = say.translateError(code, lang);
      if (code === 'unsupported') this.#say(problem);
      else this.#offer(problem, code === 'cancelled' ? say.translateButton() : say.tryAgain());
      announce(problem);
      if (waiting) this.node.querySelector('button')?.focus();
    }
  }
}
