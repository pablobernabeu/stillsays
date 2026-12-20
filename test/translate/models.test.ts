import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { root, sha256, sourceAddress } from '../../scripts/models.ts';
import { modelBytes, modelFilePath, modelFiles, modelFor, modelLanguages, modelLock } from '../../src/translate/models.ts';

const vendor = (name: string): string => resolve(root, 'vendor/bergamot', name);

describe('models.lock.json', () => {
  it('names a complete model for every language', () => {
    assert.ok(modelLanguages().length >= 20);
    for (const lang of modelLanguages()) {
      const model = modelFor(lang);
      assert.match(lang, /^[a-z]{2}$/);
      assert.ok(model?.files.model && model.files.lex, lang);
      assert.ok(model.files.vocab ?? (model.files.srcvocab && model.files.trgvocab), lang);
      for (const [, file] of modelFiles(model)) {
        assert.match(file.sha256, /^[0-9a-f]{64}$/);
        assert.match(file.rawSha256, /^[0-9a-f]{64}$/);
        assert.ok(file.bytes > 1000 && file.rawBytes > file.bytes);
        assert.match(file.path, new RegExp(`^models/${lang}-en/[\\w./-]+/${file.name}$`));
        assert.match(modelFilePath(lang, file), /^models\/[a-z]{2}\/[\w.-]+\.gz$/);
      }
      // The engine is set to this precision, and another would give nonsense.
      assert.match(model.files.model.name, /intgemm\.alphas\.bin\.gz$/);
    }
  });

  it('points to Mozilla and states sizes of a few tens of megabytes', () => {
    assert.match(modelLock.source, /^https:\/\/storage\.googleapis\.com\/moz-fx-translations-data/);
    for (const lang of modelLanguages()) {
      const bytes = modelBytes(lang) ?? 0;
      assert.ok(bytes > 10e6 && bytes < 45e6, `${lang}: ${bytes}`);
    }
    const model = modelFor('es')?.files.model;
    assert.ok(model && sourceAddress(modelLock, model).endsWith(model.name));
  });

  it('is not misled by the names of object properties', () => {
    assert.equal(modelFor('constructor'), undefined);
    assert.equal(modelBytes('so'), undefined);
  });
});

describe('the vendored engine', () => {
  it('matches the lock file and the notice', () => {
    const notice = readFileSync(vendor('NOTICE'), 'utf8');
    for (const name of ['bergamot-translator.js', modelLock.engine.name]) {
      const bytes = readFileSync(vendor(name));
      assert.ok(notice.includes(sha256(bytes)), name);
      assert.ok(notice.includes(bytes.length.toLocaleString('en-GB')), name);
    }
    const wasm = readFileSync(vendor(modelLock.engine.name));
    assert.deepEqual([wasm.length, sha256(wasm)], [modelLock.engine.bytes, modelLock.engine.sha256]);
  });

  it('carries its licence', () => {
    assert.match(readFileSync(vendor('LICENSE'), 'utf8'), /^Mozilla Public License Version 2\.0/);
    assert.ok(statSync(vendor('LICENSE')).size > 15_000);
  });
});
