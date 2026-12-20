/**
 * Shows the address behind a link only when the visible text does not give
 * it. A changed address is a change of meaning that the text alone would
 * hide.
 */
export function linkTail(visible: string, address: string): string {
  const text = visible.trim();
  const shown = readableAddress(address);
  if (!text || !shown) return '';
  const wanted = comparable(shown);
  if (text.split(/\s+/).some((word) => comparable(word) === wanted)) return '';
  // The address behind a phone number only repeats it in another notation.
  if (/^tel:/i.test(address) && /\p{Nd}/u.test(text)) return '';
  return ` (${shown})`;
}

/** Empty for what a reader could not follow, such as a path on somebody's disk. */
function readableAddress(address: string): string {
  const trimmed = address.trim();
  if (/^(?:https?|ftp):\/\//i.test(trimmed)) return trimmed;
  return /^(?:mailto|tel):([^?]+)/i.exec(trimmed)?.[1]?.trim() ?? '';
}

const AROUND = new Set('()[]<>\'"\u2018\u201c\u2019\u201d.,;:!?\u060c\u061b\u061f\u06d4\u0964');

/** A loop, because a pattern tied to the end of a long text tries every place in it. */
function withoutMarksAround(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && AROUND.has(text[start] ?? '')) start++;
  while (end > start && AROUND.has(text[end - 1] ?? '')) end--;
  return text.slice(start, end);
}

function comparable(text: string): string {
  return withoutMarksAround(text.toLowerCase())
    .replace(/^(?:https?|ftp):\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '');
}
