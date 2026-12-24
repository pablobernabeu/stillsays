/** The first page: the opening example and the tool. */

import type { Mode } from '../engine/types.ts';
import { warmUp } from './background-client.ts';
import { Announcer, focusOn, need } from './dom.ts';
import { loadEvidence } from './evidence-data.ts';
import * as say from './messages.ts';
import { readSetting, writeSetting } from './settings.ts';
import { tabs } from './tabs.ts';
import { showThreads, type Thread } from './thread-view.ts';
import { Tool } from './tool.ts';

const MODES: Mode[] = ['translation', 'rewrite'];

/** Joins the marks that share a name in the opening example. */
function openingThreads(): void {
  const frame = need('.opening-example');
  const [original, other] = [need('[data-side="original"]', frame), need('[data-side="other"]', frame)];
  const marks = (side: Element): Map<string, Element> =>
    new Map([...side.querySelectorAll('[data-fact]')].map((mark) => [mark.getAttribute('data-fact')!, mark]));
  const [left, right] = [marks(original), marks(other)];
  const threads = [...left].map(([name, from]): Thread => ({ kind: right.has(name) ? 'joined' : 'loose', from, to: right.get(name) }));
  showThreads({ frame, original, other, threads, layout: 'lines' });
}

/**
 * Both panes light up while a file is dragged over the page. One that lands
 * beside them is refused with a message, because the browser would open it in
 * place of the page, and the texts would be lost.
 */
function guideDrops(tool: () => Tool): void {
  const hasFiles = ({ dataTransfer }: DragEvent): boolean => dataTransfer?.types.includes('Files') === true;
  document.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    tool().offerDrop(true);
  });
  document.addEventListener('dragleave', ({ relatedTarget }) => {
    if (relatedTarget === null) tool().offerDrop(false);
  });
  document.addEventListener('drop', (event) => {
    tool().offerDrop(false);
    // A pane has already taken its own.
    if (!hasFiles(event) || event.defaultPrevented) return;
    event.preventDefault();
    tool().refuseDrop();
  });
}

/**
 * The sheet of questions takes the place of the page, so it gets an entry in
 * the history as well. The Back button, the natural way out on a phone, then
 * closes the sheet and leaves the texts alone. The entry holds no words of
 * the user's.
 */
class SheetPlace {
  readonly #page = need('main');
  readonly #place = need('.sheet-place');
  #build: (() => HTMLElement | undefined) | undefined;
  #returnTo = 0;
  readonly #onClosed: () => void;

  constructor(onClosed: () => void) {
    this.#onClosed = onClosed;
    // After a reload the entry is still there, and the sheet is not.
    if (history.state?.sheet) history.replaceState(null, '');
    globalThis.addEventListener('popstate', ({ state }: PopStateEvent) => {
      if (state?.sheet) this.#show();
      else this.#hide();
    });
    document.addEventListener('keydown', ({ key }) => {
      if (key === 'Escape' && this.isOpen) this.close();
    });
  }

  get isOpen(): boolean {
    return this.#place.hasChildNodes();
  }

  open(build: () => HTMLElement | undefined): void {
    this.#build = build;
    this.#returnTo = scrollY;
    history.pushState({ sheet: true }, '');
    this.#show();
  }

  close(): void {
    history.back();
  }

  #show(): void {
    const sheet = this.#build?.();
    if (!sheet) return;
    this.#place.replaceChildren(sheet);
    this.#hideRest(true);
    focusOn(need('h1', sheet));
  }

  #hide(): void {
    if (!this.isOpen) return;
    this.#place.replaceChildren();
    this.#hideRest(false);
    scrollTo({ top: this.#returnTo, behavior: 'instant' });
    this.#onClosed();
  }

  #hideRest(hidden: boolean): void {
    for (const part of this.#page.children) if (part !== this.#place) (part as HTMLElement).hidden = hidden;
  }
}

export function startCheckPage(): void {
  openingThreads();
  const announcer = new Announcer();
  document.body.append(announcer.node);
  const announce = (text: string): void => announcer.say(text);

  const tools = new Map<Mode, Tool>();
  const current = (): Tool => tools.get(modes.selected as Mode)!;
  const sheet = new SheetPlace(() => current().focusQuestions());
  for (const mode of MODES) {
    tools.set(
      mode,
      new Tool({
        mode,
        announce,
        showSheet: (build) => sheet.open(build),
        closeSheet: () => sheet.close(),
        moveToOtherMode: (original, other) => {
          const target = mode === 'translation' ? 'rewrite' : 'translation';
          modes.select(target);
          void tools.get(target)!.take(original, other);
        },
      }),
    );
  }
  const modes = tabs(
    say.modesLabel(),
    MODES.map((mode) => ({ id: mode, label: say.tabName(mode), panel: tools.get(mode)!.panel })),
    (mode) => writeSetting('tab', mode),
  );
  if (readSetting('tab') === 'rewrite') modes.select('rewrite');
  need('.tool-place').replaceChildren(modes.node, ...MODES.map((mode) => tools.get(mode)!.panel));

  document.addEventListener('keydown', (event) => {
    const way = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : undefined;
    if (way === undefined || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // These keys open a list and move the caret there.
    if ((event.target as Element).closest('select, textarea') || sheet.isOpen) return;
    if (current().step(way)) event.preventDefault();
  });
  guideDrops(current);
  // As a plain link it would add an entry to the history, which closes the sheet of questions.
  need('.skip').addEventListener('click', (event) => {
    event.preventDefault();
    focusOn(need('main'));
  });
  // The page stores nothing, so texts, marks and notes would be gone with the page. The browser asks first.
  addEventListener('beforeunload', (event) => {
    if ([...tools.values()].some(({ holdsWork }) => holdsWork)) event.preventDefault();
  });
  void loadEvidence().then((read) => {
    if (read) for (const tool of tools.values()) tool.useEvidence(read.evidence);
  });
  (globalThis.requestIdleCallback ?? setTimeout)(() => warmUp());
}
