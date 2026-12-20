/** Sends files and texts to the worker and waits for its answers. */

import type { CompareOptions } from '../engine/types.ts';
import type {
  Answers,
  BackgroundReply,
  CompareTask,
  Compared,
  FileRead,
  ReadTask,
  Source,
  Trouble,
} from './background-protocol.ts';

/** Written by the build, beside the script of the page. */
const SCRIPT = 'background.js';

/** Thrown for everything that the worker cannot do, with the reason. */
class BackgroundError extends Error {
  readonly trouble: Trouble;

  constructor(trouble: Trouble) {
    super(trouble.kind === 'fault' ? trouble.detail : trouble.kind);
    this.name = 'BackgroundError';
    this.trouble = trouble;
  }
}

export const troubleOf = (error: unknown): Trouble =>
  error instanceof BackgroundError ? error.trouble : { kind: 'fault', detail: String(error) };

interface Waiting {
  resolve(answer: Compared | FileRead): void;
  reject(error: BackgroundError): void;
}

let worker: Worker | undefined;
let lastId = 0;
const waiting = new Map<number, Waiting>();

/**
 * The worker starts from a blob, because then it inherits the security policy
 * of the page. One that is loaded by its address would escape a policy that
 * is set in a meta tag.
 */
function startWorker(): Worker {
  const address = new URL(SCRIPT, document.baseURI).href;
  const blob = URL.createObjectURL(new Blob([`import ${JSON.stringify(address)};`], { type: 'text/javascript' }));
  const started = new Worker(blob, { type: 'module' });
  started.addEventListener('message', ({ data }: MessageEvent<BackgroundReply>) => {
    const request = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.ok) request?.resolve(data.answer);
    else request?.reject(new BackgroundError(data.trouble));
  });
  started.addEventListener('error', (event) => {
    const error = new BackgroundError({ kind: 'fault', detail: event.message || 'the worker did not start' });
    for (const { reject } of waiting.values()) reject(error);
    waiting.clear();
    started.terminate();
    worker = undefined;
  });
  return started;
}

function ask<T extends CompareTask | ReadTask>(task: T): Promise<Answers[T['type']]> {
  worker ??= startWorker();
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve: (answer) => resolve(answer as Answers[T['type']]), reject });
    worker?.postMessage({ ...task, id });
  });
}

export const compareInBackground = (original: Source, other: Source, options: CompareOptions): Promise<Compared> =>
  ask({ type: 'compare', original, other, options });

export const readInBackground = (file: File, lang?: ReadTask['lang']): Promise<FileRead> => ask({ type: 'read', file, lang });

/** Loads the worker ahead of the first comparison, when the page has nothing else to do. */
export function warmUp(): void {
  worker ??= startWorker();
}
