/**
 * What is known in advance about the engine and the models: names, sizes and
 * checksums. They are compiled into the page, so a model file that was changed
 * on the server is refused.
 */

import type { LangCode } from '../engine/types.ts';
import lock from '../../models.lock.json' with { type: 'json' };

/** The engine's own names for the files of a model. */
export type FileRole = 'model' | 'lex' | 'vocab' | 'srcvocab' | 'trgvocab';

export interface PinnedFile {
  name: string;
  /** Size and SHA-256 of the file as served. */
  bytes: number;
  sha256: string;
}

export interface ModelFile extends PinnedFile {
  /** Address of the original, relative to `ModelLock.source`. */
  path: string;
  /** Size and SHA-256 once decompressed. */
  rawBytes: number;
  rawSha256: string;
}

export interface LockedModel {
  architecture: string;
  files: Partial<Record<FileRole, ModelFile>>;
}

export interface ModelLock {
  source: string;
  registry: string;
  registryGenerated: string;
  licence: string;
  engine: PinnedFile & { version: string };
  models: Record<LangCode, LockedModel>;
}

export const modelLock: ModelLock = lock;

/** Languages with a model into English, in alphabetical order of code. */
export function modelLanguages(from: ModelLock = modelLock): LangCode[] {
  return Object.keys(from.models).sort();
}

export function modelFor(lang: LangCode, from: ModelLock = modelLock): LockedModel | undefined {
  return Object.hasOwn(from.models, lang) ? from.models[lang] : undefined;
}

export function modelFiles(model: LockedModel): [FileRole, ModelFile][] {
  return Object.entries(model.files) as [FileRole, ModelFile][];
}

/** Download size of a model, for `LanguageStatus.modelBytes`. */
export function modelBytes(lang: LangCode, from: ModelLock = modelLock): number | undefined {
  const model = modelFor(lang, from);
  return model && modelFiles(model).reduce((sum, [, file]) => sum + file.bytes, 0);
}

/** Where a model file is served, relative to the root of the site. */
export function modelFilePath(lang: LangCode, file: PinnedFile): string {
  return `models/${lang}/${file.name}`;
}

/** Where the files of the engine are served, relative to the root of the site. */
export const ENGINE_FOLDER = 'engine';
