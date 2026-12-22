/**
 * Word stores characters of symbol fonts by their place in the font. Those
 * that carry meaning in letters and leaflets are mapped to Unicode: ticks and
 * boxes, arrows, and the comparison signs and Greek letters found in doses.
 */

const SYMBOL_FONT: Readonly<Record<number, string>> = {
  0x22: '∀', 0x24: '∃', 0x27: '∋', 0x2a: '∗', 0x2d: '−', 0x40: '≅',
  0x41: 'Α', 0x42: 'Β', 0x43: 'Χ', 0x44: 'Δ', 0x45: 'Ε', 0x46: 'Φ', 0x47: 'Γ', 0x48: 'Η',
  0x49: 'Ι', 0x4a: 'ϑ', 0x4b: 'Κ', 0x4c: 'Λ', 0x4d: 'Μ', 0x4e: 'Ν', 0x4f: 'Ο', 0x50: 'Π',
  0x51: 'Θ', 0x52: 'Ρ', 0x53: 'Σ', 0x54: 'Τ', 0x55: 'Υ', 0x56: 'ς', 0x57: 'Ω', 0x58: 'Ξ',
  0x59: 'Ψ', 0x5a: 'Ζ', 0x5c: '∴', 0x5e: '⊥',
  0x61: 'α', 0x62: 'β', 0x63: 'χ', 0x64: 'δ', 0x65: 'ε', 0x66: 'φ', 0x67: 'γ', 0x68: 'η',
  0x69: 'ι', 0x6a: 'ϕ', 0x6b: 'κ', 0x6c: 'λ', 0x6d: 'μ', 0x6e: 'ν', 0x6f: 'ο', 0x70: 'π',
  0x71: 'θ', 0x72: 'ρ', 0x73: 'σ', 0x74: 'τ', 0x75: 'υ', 0x76: 'ϖ', 0x77: 'ω', 0x78: 'ξ',
  0x79: 'ψ', 0x7a: 'ζ', 0x7e: '∼',
  0xa0: '€', 0xa2: '′', 0xa3: '≤', 0xa4: '⁄', 0xa5: '∞', 0xab: '↔', 0xac: '←', 0xad: '↑',
  0xae: '→', 0xaf: '↓', 0xb0: '°', 0xb1: '±', 0xb2: '″', 0xb3: '≥', 0xb4: '×', 0xb5: '∝',
  0xb7: '•', 0xb8: '÷', 0xb9: '≠', 0xba: '≡', 0xbb: '≈', 0xbc: '…', 0xd2: '®', 0xd3: '©',
  0xd4: '™', 0xd6: '√', 0xd7: '⋅', 0xd8: '¬', 0xde: '⇒', 0xe2: '®', 0xe3: '©', 0xe4: '™', 0xe5: '∑',
};

const WINGDINGS: Readonly<Record<number, string>> = {
  0x28: '☎', 0x29: '✆', 0x2a: '✉', 0x36: '⌛', 0x3a: '🖥', 0x46: '☞', 0x4a: '☺', 0x4c: '☹',
  0x6c: '●', 0x6e: '■', 0x6f: '□', 0x71: '❑', 0x75: '◆', 0x76: '❖', 0x9f: '•', 0xa7: '▪', 0xa8: '◻',
  0xd8: '➢', 0xdf: '←', 0xe0: '→', 0xe1: '↑', 0xe2: '↓', 0xe8: '➔', 0xef: '⇦', 0xf0: '⇨',
  0xfb: '✗', 0xfc: '✓', 0xfd: '☒', 0xfe: '☑',
};

const WINGDINGS_2: Readonly<Record<number, string>> = {
  0x27: '☎', 0x4f: '✗', 0x50: '✓', 0x51: '☒', 0x52: '☑', 0x54: '☒', 0xa3: '☐',
};

const FONTS: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  symbol: SYMBOL_FONT,
  wingdings: WINGDINGS,
  'wingdings 2': WINGDINGS_2,
};

/**
 * Returns an empty string for an ornament that has no mapping, because the
 * raw code would show as an empty box or as an unrelated letter.
 */
export function symbolText(font: string, hexCode: string): string {
  if (!/^[0-9a-f]{1,4}$/i.test(hexCode)) return '';
  const code = Number.parseInt(hexCode, 16);
  const place = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code;
  // A font named after a property of every object, such as 'Constructor', must not find a table.
  const table = Object.hasOwn(FONTS, font.toLowerCase()) ? FONTS[font.toLowerCase()] : undefined;
  if (table) return table[place] ?? (table === SYMBOL_FONT && isPlain(place) ? String.fromCharCode(place) : '');
  return code >= 0xe000 && code <= 0xf8ff ? '' : String.fromCharCode(code);
}

/** Letters typed in a symbol font, as in the tick boxes 'o' of many forms. */
export function symbolRun(font: string, text: string): string {
  if (!Object.hasOwn(FONTS, font.toLowerCase())) return text;
  return text.replace(/[!-\u00ff\uf021-\uf0ff]/g, (character) => symbolText(font, character.charCodeAt(0).toString(16)));
}

/** Digits and most punctuation sit at their usual places in the Symbol font. */
function isPlain(place: number): boolean {
  return place >= 0x20 && place <= 0x3f;
}
