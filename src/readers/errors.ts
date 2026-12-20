export type ReadErrorCode =
  /** Not a Word file in the current format. `found` may say what it is. */
  | 'not-a-docx'
  /** Protected by a password. */
  | 'encrypted'
  /** The file, or what it unpacks to, is over the limit. */
  | 'too-large'
  /** It starts like a Word file or a text file and cannot be read to the end. */
  | 'damaged'
  /** It was read and holds no text, as with a scan pasted into Word. */
  | 'empty';

/** What a refused file looks like, so that the page can suggest a way out. */
export type FoundFormat =
  | 'old-word'
  | 'pdf'
  | 'rtf'
  | 'open-document'
  | 'spreadsheet'
  | 'presentation'
  | 'image'
  | 'other';

/** The only error that the readers throw on purpose. The page words it. */
export class ReadError extends Error {
  readonly code: ReadErrorCode;
  readonly found: FoundFormat | undefined;

  constructor(code: ReadErrorCode, detail?: string, found?: FoundFormat) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'ReadError';
    this.code = code;
    this.found = found;
  }
}
