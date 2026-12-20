/** Messages between the page and the worker. Each request gets one reply. */

import type { ModelBytes } from './engine.ts';
import type { TranslateErrorCode } from './errors.ts';

export interface StartRequest {
  type: 'start';
  id: number;
  lang: string;
  /** Address of the engine's script. */
  script: string;
  wasm: ArrayBuffer;
  files: ModelBytes;
}

export interface TranslateRequest {
  type: 'translate';
  id: number;
  text: string;
}

export type Request = StartRequest | TranslateRequest;

export type Reply =
  | { id: number; ok: true; text: string; memoryBytes: number }
  | { id: number; ok: false; code: TranslateErrorCode; detail: string };
