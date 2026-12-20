/** Collects the visible text of one paragraph, with the links inside it. */

import { linkTail } from './links.ts';

export class ParagraphText {
  /** Joined once at the end, since a paragraph can hold thousands of runs. */
  readonly #pieces: string[] = [];
  /** `start` is the place of its first piece. */
  #link: { address: string; start: number; closed: boolean } | undefined;

  append(piece: string): void {
    if (!piece) return;
    if (this.#link?.closed) this.#settleLink();
    this.#pieces.push(piece);
  }

  /**
   * Word splits one link into neighbours when part of it is formatted. They
   * are joined again here, so that the address is added once at the end.
   */
  openLink(address: string): void {
    if (this.#link?.closed && this.#link.address === address) {
      this.#link.closed = false;
      return;
    }
    this.#settleLink();
    this.#link = { address, start: this.#pieces.length, closed: false };
  }

  closeLink(): void {
    if (this.#link) this.#link.closed = true;
  }

  finish(): string {
    this.#settleLink();
    return this.#pieces.join('');
  }

  #settleLink(): void {
    if (!this.#link) return;
    const { address, start } = this.#link;
    this.#link = undefined;
    const visible = this.#pieces.slice(start).join('');
    const tail = linkTail(visible, address);
    if (!tail) return;
    const end = visible.trimEnd().length;
    this.#pieces.length = start;
    this.#pieces.push(visible.slice(0, end), tail, visible.slice(end));
  }
}
