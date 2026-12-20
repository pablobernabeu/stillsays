export type TranslateErrorCode =
  /** A file could not be fetched: no connection, or the server is out of reach. */
  | 'offline'
  /** The server answered, and it does not have the file. */
  | 'unavailable'
  /** A file differs from the pinned one, also after a second download. */
  | 'checksum'
  /** The device has too little free memory. */
  | 'no-memory'
  /** This browser cannot run the engine, or the language has no model. */
  | 'unsupported'
  /** The caller stopped the work, or disposed of the translator. */
  | 'cancelled'
  /** The engine failed in a way that none of the above explains. */
  | 'engine';

/** The only error that the translator throws. The page words it. */
export class TranslateError extends Error {
  readonly code: TranslateErrorCode;

  constructor(code: TranslateErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'TranslateError';
    this.code = code;
  }
}

/** WebAssembly reports a lack of memory in several ways, none of them typed. */
const MEMORY = /out of memory|\boom\b|bad_alloc|enlarge memory|allocation failed|array buffer allocation|could not allocate/i;
const NETWORK = /NetworkError/;
const UNSUPPORTED = /CompileError|LinkError|invalid (?:opcode|value type)|unsafe-eval|is not defined|is not a constructor/i;

/** Turns whatever the engine or the browser threw into a typed error. */
export function engineError(error: unknown): TranslateError {
  if (error instanceof TranslateError) return error;
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (MEMORY.test(detail)) return new TranslateError('no-memory', detail);
  if (NETWORK.test(detail)) return new TranslateError('offline', detail);
  return new TranslateError(UNSUPPORTED.test(detail) ? 'unsupported' : 'engine', detail);
}
