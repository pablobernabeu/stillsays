import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { forgetOldSettings, readSetting, writeSetting } from '../../src/app/settings.ts';

/** Storage in memory, with the same interface as the browser's. */
class FakeStorage implements Storage {
  readonly #items = new Map<string, string>();
  /** How often a key or a value was read. */
  reads = 0;
  [name: string]: unknown;

  get length(): number {
    return this.#items.size;
  }

  key(index: number): string | null {
    this.reads += 1;
    return [...this.#items.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    this.reads += 1;
    return this.#items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.#items.set(key, value);
  }

  removeItem(key: string): void {
    this.#items.delete(key);
  }

  clear(): void {
    this.#items.clear();
  }

  entries(): [string, string][] {
    return [...this.#items];
  }
}

// Node has storage of its own, or none, depending on its version and flags.
const NAMES = ['localStorage', 'sessionStorage'] as const;
const saved = NAMES.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
let local: FakeStorage;
let session: FakeStorage;

function place(name: (typeof NAMES)[number], value: PropertyDescriptor): void {
  Object.defineProperty(globalThis, name, { configurable: true, ...value });
}

beforeEach(() => {
  local = new FakeStorage();
  session = new FakeStorage();
  place('localStorage', { value: local });
  place('sessionStorage', { value: session });
});

afterEach(() => {
  NAMES.forEach((name, index) => {
    const descriptor = saved[index];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
  });
});

describe('the settings', () => {
  test('are kept for the browser tab alone', () => {
    assert.equal(readSetting('theme'), undefined);
    writeSetting('theme', 'dark');
    writeSetting('tab', 'rewrite');
    assert.equal(readSetting('theme'), 'dark');
    assert.deepEqual(session.entries(), [['stillsays-theme', 'dark'], ['stillsays-tab', 'rewrite']]);
    assert.equal(local.length, 0);
  });

  test('left by earlier versions are removed unread, and the keys of other sites stay unread', () => {
    local.setItem('stillsays-theme', 'dark');
    local.setItem('other-site-theme', 'light');
    local.setItem('stillsays-tab', 'rewrite');
    forgetOldSettings();
    assert.deepEqual(local.entries(), [['other-site-theme', 'light']]);
    assert.equal(local.reads, 0);
    assert.equal(session.length, 0);
  });

  test('do no harm where the browser refuses storage', () => {
    const refused = { get: (): never => { throw new DOMException('refused', 'SecurityError'); } };
    place('localStorage', refused);
    place('sessionStorage', refused);
    writeSetting('theme', 'dark');
    assert.equal(readSetting('theme'), undefined);
    forgetOldSettings();
  });
});
