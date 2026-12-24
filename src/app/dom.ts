/**
 * Builds elements without ever parsing a string as HTML, so nothing in a
 * user's document can become part of the page.
 */

export type Child = Node | string | false | undefined;

type AttributeValue = string | number | boolean | undefined;

interface Props {
  class?: string | undefined;
  on?: { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };
  /** `true` writes an empty attribute, and `false` or `undefined` none. */
  [attribute: string]: AttributeValue | Props['on'];
}

function applyProps(node: Element, { class: className, on, ...attributes }: Props): void {
  if (className) node.setAttribute('class', className);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false || typeof value === 'object') continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const [type, listener] of Object.entries(on ?? {})) {
    node.addEventListener(type, listener as EventListener);
  }
}

function append(node: Element, children: Child[]): void {
  for (const child of children) if (child !== undefined && child !== false) node.append(child);
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  applyProps(node, props);
  append(node, children);
  return node;
}

/**
 * Puts a field for the user's own words into a form that asks the browser not
 * to keep them. Microsoft Edge 159 wrote notes, and texts of fewer than 1,024
 * characters, to the user's profile in plain text once the page was closed,
 * even where the field said `autocomplete="off"`. It kept nothing from a field
 * that stood in a form with `autocomplete="off"` from the start, before the
 * field was put into the page. A form added around the field later did not
 * help. No standard promises any of this, so it needs testing again with new
 * versions of Edge. docs/DESIGN.md says how.
 */
export function unsaved(field: HTMLTextAreaElement): HTMLFormElement {
  field.setAttribute('autocomplete', 'off');
  return el('form', { autocomplete: 'off' }, field);
}

const SVG = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  applyProps(node, props);
  append(node, children);
  return node;
}

/** Finds a part of the page that has to be there. */
export function need<T extends Element = HTMLElement>(selector: string, within: ParentNode = document): T {
  const found = within.querySelector<T>(selector);
  if (!found) throw new Error(`the page has no ${selector}`);
  return found;
}

/**
 * A region that screen readers read out when its text changes. The text is
 * cleared first, because a message that is repeated word for word is ignored.
 */
export class Announcer {
  readonly node = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });

  say(text: string): void {
    this.node.textContent = '';
    setTimeout(() => {
      this.node.textContent = text;
    }, 50);
  }
}

/** Moves the focus to something that is not a control, such as a heading. */
export function focusOn(node: HTMLElement, scroll: ScrollIntoViewOptions = { block: 'start' }): void {
  if (!node.hasAttribute('tabindex')) node.tabIndex = -1;
  node.focus({ preventScroll: true });
  node.scrollIntoView({ behavior: 'instant', ...scroll });
}
