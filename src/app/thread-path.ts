/**
 * The geometry of the thread that joins a fact to its counterpart. Three
 * routes cover the layouts of the page. Coordinates are relative to the frame
 * that holds both passages.
 */

export interface Point {
  x: number;
  y: number;
}

/** A frayed end: where it is and which way the thread was going, in degrees. */
interface Fray extends Point {
  angle: number;
}

export interface Drawing {
  paths: string[];
  frays: Fray[];
}

/**
 * 'joined' runs from end to end, 'broken' has both ends and a gap, and
 * 'loose' starts on one side and reaches nothing.
 */
export type ThreadKind = 'joined' | 'broken' | 'loose';

const r = (value: number): number => Math.round(value * 10) / 10;

/** Between two threads that share a line of text. */
const LANE = 3;

/** Under the rest of the line to the edge of its column, where the gutter begins. */
function runOut(from: Point, edge: number, lane: number): { path: string; y: number } {
  const y = from.y + lane * LANE;
  const step = Math.sign(edge - from.x) * Math.min(8, Math.abs(edge - from.x));
  const ease = lane === 0 ? '' : `Q${r(from.x + step / 2)} ${r(y)} ${r(from.x + step)} ${r(y)}`;
  return { path: `M${r(from.x)} ${r(from.y)}${ease}H${r(edge)}`, y };
}

interface AcrossOptions {
  /** Edges of the gutter between the two columns. */
  gutter: [left: number, right: number];
  lanes: [left: number, right: number];
}

/** Side by side: along the line, across the gutter and along the line again. */
export function across(kind: ThreadKind, from: Point | undefined, to: Point | undefined, options: AcrossOptions): Drawing {
  const [left, right] = options.gutter;
  const width = right - left;
  const start = from && runOut(from, left, options.lanes[0]);
  const end = to && runOut(to, right, options.lanes[1]);
  if (kind === 'joined' && start && end) {
    const middle = r(left + width / 2);
    return {
      paths: [`${start.path}C${middle} ${r(start.y)} ${middle} ${r(end.y)} ${r(right)} ${r(end.y)}${`H${r(to!.x)}`}`],
      frays: [],
    };
  }
  // Both ends droop a little, since nothing holds them any more.
  const reach = width * (kind === 'loose' ? 0.45 : 0.28);
  const droop = kind === 'loose' ? 12 : 6;
  const paths: string[] = [];
  const frays: Fray[] = [];
  for (const [piece, edge, way] of [[start, left, 1], [end, right, -1]] as const) {
    if (!piece) continue;
    const tip = { x: edge + way * reach, y: piece.y + droop };
    paths.push(
      `${piece.path}C${r(edge + way * reach * 0.5)} ${r(piece.y)} ${r(edge + way * reach * 0.85)} ${r(piece.y + droop * 0.3)} ${r(tip.x)} ${r(tip.y)}`,
    );
    frays.push({ ...tip, angle: way === 1 ? 30 : 150 });
  }
  return { paths, frays };
}

interface MarginOptions {
  /** Where this thread runs down the margin. */
  x: number;
  /** The space between the two passages. */
  gap: [top: number, bottom: number];
}

const CORNER = 7;

/** One above the other, as on a phone: out to the margin, down it and back in. */
export function alongMargin(kind: ThreadKind, from: Point | undefined, to: Point | undefined, { x, gap }: MarginOptions): Drawing {
  const down = from && `M${r(from.x)} ${r(from.y)}H${r(x + CORNER)}Q${r(x)} ${r(from.y)} ${r(x)} ${r(from.y + CORNER)}`;
  const up = to && `M${r(to.x)} ${r(to.y)}H${r(x + CORNER)}Q${r(x)} ${r(to.y)} ${r(x)} ${r(to.y - CORNER)}`;
  if (kind === 'joined' && down && up && to) {
    return {
      paths: [`${down}V${r(to.y - CORNER)}Q${r(x)} ${r(to.y)} ${r(x + CORNER)} ${r(to.y)}H${r(to.x)}`],
      frays: [],
    };
  }
  const middle = (gap[0] + gap[1]) / 2;
  // Room for both frayed ends between the pieces.
  const clear = 17;
  const paths: string[] = [];
  const frays: Fray[] = [];
  if (down) {
    paths.push(`${down}V${r(middle - clear)}`);
    frays.push({ x, y: middle - clear, angle: 90 });
  }
  if (up) {
    paths.push(`${up}V${r(middle + clear)}`);
    frays.push({ x, y: middle + clear, angle: -90 });
  }
  return { paths, frays };
}

/** Between two single lines set one above the other, as in the opening view. */
export function between(kind: ThreadKind, from: Point | undefined, to: Point | undefined, depth: number): Drawing {
  if (kind === 'joined' && from && to) {
    const bend = (to.y - from.y) * 0.55;
    return {
      paths: [`M${r(from.x)} ${r(from.y)}C${r(from.x)} ${r(from.y + bend)} ${r(to.x)} ${r(to.y - bend)} ${r(to.x)} ${r(to.y)}`],
      frays: [],
    };
  }
  const start = from ?? to;
  if (!start) return { paths: [], frays: [] };
  const way = from ? 1 : -1;
  const fall = depth * 0.6 * way;
  const tip = { x: start.x - 9, y: start.y + fall };
  return {
    paths: [`M${r(start.x)} ${r(start.y)}C${r(start.x)} ${r(start.y + fall * 0.5)} ${r(tip.x + 13)} ${r(start.y + fall * 0.6)} ${r(tip.x)} ${r(tip.y)}`],
    frays: [{ ...tip, angle: 122 * way }],
  };
}

/** Three short fibres that spread out from the end of a broken thread. */
export const FIBRES = ['M-3 0C3 -.5 7 -3.5 13 -2.5', 'M-3 0C4 .5 6 2.5 11 1.5', 'M-3 0C1 1 4 5.5 8 6'];
