/**
 * Draws the threads over a pair of passages and keeps them in place when the
 * text wraps anew. The drawing is decoration: every card says the same in
 * words, so it is hidden from screen readers.
 */

import { svg } from './dom.ts';
import { across, alongMargin, between, FIBRES, type Drawing, type Point, type ThreadKind } from './thread-path.ts';

export interface Thread {
  kind: ThreadKind;
  from?: Element | undefined;
  to?: Element | undefined;
}

interface ThreadFrame {
  /** Positioned ancestor of both passages. */
  frame: HTMLElement;
  original: HTMLElement;
  other: HTMLElement;
  threads: Thread[];
  /** 'lines' is for two single lines, one above the other. */
  layout: 'columns' | 'lines';
}

interface Placed extends Thread {
  start?: DOMRect | undefined;
  end?: DOMRect | undefined;
}

const frames = new WeakMap<Element, () => void>();

/** One observer serves all cards, because a long document can have hundreds. */
let observer: ResizeObserver | undefined;

function watch(frame: HTMLElement, draw: () => void): void {
  observer ??= new ResizeObserver((entries) => {
    for (const { target } of entries) frames.get(target)?.();
  });
  frames.set(frame, draw);
  observer.observe(frame);
}

/** The box of a mark on its last or first line, since a mark can wrap. */
function box(node: Element | undefined, which: 'first' | 'last'): DOMRect | undefined {
  const boxes = node ? [...node.getClientRects()].filter(({ width }) => width > 0) : [];
  return which === 'first' ? boxes[0] : boxes.at(-1);
}

const sameLine = (a: DOMRect, b: DOMRect): boolean => Math.abs(a.bottom - b.bottom) < 3;

/** Threads on one line of text run below each other, the one nearest to the gutter on top. */
function lanesOf(boxes: (DOMRect | undefined)[], nearestFirst: (a: DOMRect, b: DOMRect) => number): number[] {
  return boxes.map((own) =>
    own ? boxes.filter((box) => box && box !== own && sameLine(box, own) && nearestFirst(box, own) < 0).length : 0,
  );
}

function drawAcross(placed: Placed[], at: (x: number, y: number) => Point, left: DOMRect, right: DOMRect): Drawing[] {
  const starts = lanesOf(placed.map(({ start }) => start), (a, b) => b.right - a.right);
  const ends = lanesOf(placed.map(({ end }) => end), (a, b) => a.left - b.left);
  const gutter: [number, number] = [at(left.right, 0).x, at(right.left, 0).x];
  return placed.map(({ kind, start, end }, index) =>
    across(kind, start && at(start.right, start.bottom), end && at(end.left, end.bottom), {
      gutter,
      lanes: [starts[index] ?? 0, ends[index] ?? 0],
    }),
  );
}

/** Space between the edge of a passage and the first thread, and between two threads. */
const MARGIN_INSET = 8;
const MARGIN_STEP = 4;

function drawInMargin(placed: Placed[], at: (x: number, y: number) => Point, top: DOMRect, bottom: DOMRect): Drawing[] {
  const gap: [number, number] = [at(0, top.bottom).y, at(0, bottom.top).y];
  return placed.map(({ kind, start, end }, index) =>
    alongMargin(kind, start && at(start.left, start.bottom), end && at(end.left, end.bottom), {
      x: at(top.left, 0).x + MARGIN_INSET + (index % 4) * MARGIN_STEP,
      gap,
    }),
  );
}

function drawBetween(placed: Placed[], at: (x: number, y: number) => Point, top: DOMRect, bottom: DOMRect): Drawing[] {
  const middle = (rect: DOMRect): number => rect.left + rect.width / 2;
  return placed.map(({ kind, start, end }) =>
    between(kind, start && at(middle(start), start.bottom), end && at(middle(end), end.top), bottom.top - top.bottom),
  );
}

function figure(kind: ThreadKind, { paths, frays }: Drawing): SVGGElement {
  return svg(
    'g',
    { class: `thread thread-${kind}` },
    ...paths.map((d) => svg('path', { d, pathLength: 1, class: 'thread-line' })),
    ...frays.map(({ x, y, angle }) =>
      svg(
        'g',
        { class: 'thread-fray', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle})` },
        ...FIBRES.map((d) => svg('path', { d })),
      ),
    ),
  );
}

export function showThreads({ frame, original, other, threads, layout }: ThreadFrame): void {
  const canvas = svg('svg', { class: 'threads', 'aria-hidden': 'true', focusable: 'false' });
  frame.prepend(canvas);
  const draw = (): void => {
    const origin = frame.getBoundingClientRect();
    // A frame in a closed group has no size. It is drawn when it opens.
    if (origin.width === 0) return;
    const at = (x: number, y: number): Point => ({ x: x - origin.left, y: y - origin.top });
    const [first, second] = [original.getBoundingClientRect(), other.getBoundingClientRect()];
    const stacked = second.top >= first.bottom;
    const placed = threads
      .map((thread): Placed => ({
        ...thread,
        start: box(thread.from, stacked ? 'first' : 'last'),
        end: box(thread.to, 'first'),
      }))
      .filter(({ start, end }) => start || end);
    const route = layout === 'lines' ? drawBetween : stacked ? drawInMargin : drawAcross;
    const drawings = route(placed, at, first, second);
    canvas.replaceChildren(...drawings.map((drawing, index) => figure(placed[index]!.kind, drawing)));
  };
  watch(frame, draw);
}
