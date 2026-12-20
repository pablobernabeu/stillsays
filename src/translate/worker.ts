/**
 * Runs the engine away from the page, which stays responsive. It receives all
 * files from the page and fetches nothing but the engine's script.
 *
 * This is a classic worker, because the script defines a global function and
 * cannot be imported as a module.
 */

import { startEngine, type Engine, type LoadBergamot } from './engine.ts';
import { engineError, TranslateError } from './errors.ts';
import type { Reply, Request } from './protocol.ts';

declare const loadBergamot: LoadBergamot;

const scope = self as unknown as DedicatedWorkerGlobalScope;
let engine: Engine | undefined;

async function handle(request: Request): Promise<string> {
  if (request.type === 'start') {
    scope.importScripts(request.script);
    engine = await startEngine(loadBergamot, request.wasm, request.files, request.lang);
    return '';
  }
  if (!engine) throw new TranslateError('engine', 'a sentence came before the model');
  return engine.translate([request.text])[0] ?? '';
}

scope.addEventListener('message', async ({ data }: MessageEvent<Request>) => {
  let reply: Reply;
  try {
    const text = await handle(data);
    reply = { id: data.id, ok: true, text, memoryBytes: engine?.memoryBytes() ?? 0 };
  } catch (error) {
    const { code, message } = engineError(error);
    reply = { id: data.id, ok: false, code, detail: message };
  }
  scope.postMessage(reply);
});
