/**
 * Runs one model in the Bergamot engine. Nothing here depends on a browser,
 * so the worker, the tests and the benchmark share it.
 */

import { engineError, TranslateError } from './errors.ts';
import type { FileRole } from './models.ts';

interface Freed {
  delete(): void;
}

interface Vector<Item> extends Freed {
  size(): number;
  get(index: number): Item;
  push_back(item: Item): void;
}

interface AlignedMemory extends Freed {
  getByteArrayView(): Uint8Array;
}

interface Response extends Freed {
  getTranslatedText(): string;
}

interface ResponseOptions {
  qualityScores: boolean;
  alignment: boolean;
  html: boolean;
}

/** The part of the engine's own interface that is used here. */
export interface Bergamot {
  AlignedMemory: new (size: number, alignment: number) => AlignedMemory;
  AlignedMemoryList: new () => Vector<AlignedMemory>;
  VectorString: new () => Vector<string>;
  VectorResponseOptions: new () => Vector<ResponseOptions>;
  TranslationModel: new (
    source: string,
    target: string,
    config: string,
    model: AlignedMemory,
    shortlist: AlignedMemory | null,
    vocabularies: Vector<AlignedMemory>,
    quality: null,
  ) => Freed;
  BlockingService: new (options: { cacheSize: number }) => {
    translate(model: Freed, texts: Vector<string>, options: Vector<ResponseOptions>): Vector<Response>;
  };
}

/** The function that the engine's script defines. */
export type LoadBergamot = (options: {
  wasmBinary: ArrayBuffer;
  wasmMemory: WebAssembly.Memory;
  print: (text: string) => void;
  printErr: (text: string) => void;
  onAbort: (reason: unknown) => void;
  onRuntimeInitialized: () => void;
}) => Bergamot;

export type ModelBytes = Partial<Record<FileRole, Uint8Array>>;

export interface Engine {
  /** One translation for each text, in order. Texts must not be empty. */
  translate(texts: readonly string[]): string[];
  /** Memory taken by the engine and the model. */
  memoryBytes(): number;
}

const MEMORY_PAGE = 64 * 1024;

/** The engine grows as needed, and a low start keeps the total lower. */
const INITIAL_PAGES = (40 * 1024 * 1024) / MEMORY_PAGE;

/**
 * Four times what a sentence needs. With a limit the engine fails in a way
 * that can be reported, where a computer without memory would close the tab.
 */
const MOST_MEMORY = 1024 * 1024 * 1024;

/** Alignment in memory that the engine requires for each kind of file. */
const ALIGNMENT: Readonly<Record<FileRole, number>> = {
  model: 256,
  lex: 64,
  vocab: 64,
  srcvocab: 64,
  trgvocab: 64,
};

/**
 * The settings of Firefox, where these models are tuned and tested. The
 * precision has to match the files, whose names end in 'intgemm.alphas.bin'.
 */
const SETTINGS: Readonly<Record<string, string>> = {
  'beam-size': '1',
  normalize: '1.0',
  'word-penalty': '0',
  'max-length-break': '128',
  'mini-batch-words': '1024',
  workspace: '128',
  'max-length-factor': '2.0',
  'skip-cost': 'true',
  'cpu-threads': '0',
  quiet: 'true',
  'quiet-translation': 'true',
  'gemm-precision': 'int8shiftAlphaAll',
  alignment: 'soft',
};

/** The engine reads its settings as indented lines and rejects other layouts. */
function settingsText(): string {
  const indent = ' '.repeat(12);
  const lines = Object.entries(SETTINGS).map(([name, value]) => `${indent}${name}: ${value}\n`);
  return `\n${lines.join('')}${indent}`;
}

export async function startEngine(
  loadBergamot: LoadBergamot,
  wasmBinary: ArrayBuffer,
  files: ModelBytes,
  lang: string,
  mostMemory = MOST_MEMORY,
): Promise<Engine> {
  const memory = watchedMemory(mostMemory);
  const engine = await memory.explain(async () => {
    const bergamot = await startRuntime(loadBergamot, wasmBinary, memory.wasm);
    return buildEngine(bergamot, files, lang);
  });
  return {
    memoryBytes: () => memory.wasm.buffer.byteLength,
    translate: (texts) => memory.explainNow(() => engine(texts)),
  };
}

/**
 * When memory runs out the engine only says that it stopped. Watching the
 * requests for more memory tells this cause from all others.
 */
function watchedMemory(most: number): {
  wasm: WebAssembly.Memory;
  explain<Result>(work: () => Promise<Result>): Promise<Result>;
  explainNow<Result>(work: () => Result): Result;
} {
  const maximum = Math.floor(most / MEMORY_PAGE);
  const wasm = new WebAssembly.Memory({ initial: Math.min(INITIAL_PAGES, maximum), maximum });
  let refused = false;
  wasm.grow = (pages) => {
    try {
      return WebAssembly.Memory.prototype.grow.call(wasm, pages);
    } catch (error) {
      refused = true;
      throw error;
    }
  };
  const typed = (error: unknown): TranslateError =>
    refused ? new TranslateError('no-memory', `${wasm.buffer.byteLength} bytes were in use`) : engineError(error);
  return {
    wasm,
    async explain(work) {
      try {
        return await work();
      } catch (error) {
        throw typed(error);
      }
    },
    explainNow(work) {
      try {
        return work();
      } catch (error) {
        throw typed(error);
      }
    },
  };
}

function buildEngine(bergamot: Bergamot, files: ModelBytes, lang: string): Engine['translate'] {
  const place = (role: FileRole): AlignedMemory | undefined => {
    const bytes = files[role];
    if (!bytes) return undefined;
    const aligned = new bergamot.AlignedMemory(bytes.byteLength, ALIGNMENT[role]);
    aligned.getByteArrayView().set(bytes);
    return aligned;
  };

  const vocabularies = new bergamot.AlignedMemoryList();
  for (const role of files.vocab ? (['vocab'] as const) : (['srcvocab', 'trgvocab'] as const)) {
    const vocabulary = place(role);
    if (!vocabulary) throw new Error(`the model has no ${role}`);
    vocabularies.push_back(vocabulary);
  }
  const weights = place('model');
  if (!weights) throw new Error('the model has no weights');
  const model = new bergamot.TranslationModel(
    lang,
    'en',
    settingsText(),
    weights,
    place('lex') ?? null,
    vocabularies,
    null,
  );
  const service = new bergamot.BlockingService({ cacheSize: 0 });

  return (texts) => {
    const messages = new bergamot.VectorString();
    const options = new bergamot.VectorResponseOptions();
    for (const text of texts) {
      messages.push_back(text);
      options.push_back({ qualityScores: false, alignment: false, html: false });
    }
    const responses = service.translate(model, messages, options);
    const translations: string[] = [];
    for (let at = 0; at < responses.size(); at++) {
      const response = responses.get(at);
      translations.push(response.getTranslatedText());
      response.delete();
    }
    // After an error the engine is discarded whole, so only success tidies up.
    for (const used of [messages, options, responses]) used.delete();
    return translations;
  };
}

function startRuntime(
  loadBergamot: LoadBergamot,
  wasmBinary: ArrayBuffer,
  wasmMemory: WebAssembly.Memory,
): Promise<Bergamot> {
  return new Promise((resolve, reject) => {
    const bergamot = loadBergamot({
      wasmBinary,
      wasmMemory,
      print: () => undefined,
      printErr: () => undefined,
      onAbort: (reason) => reject(new Error(`the engine stopped: ${String(reason)}`)),
      // Called at a moment when `bergamot` may not have been assigned yet.
      onRuntimeInitialized: () => queueMicrotask(() => resolve(bergamot)),
    });
  });
}
