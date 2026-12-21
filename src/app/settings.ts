/**
 * The page remembers two things, the theme and the tab, and only once the
 * visitor has chosen them. They are kept for the browser tab alone, so that
 * nothing outlives the visit. Nothing about a document is ever kept.
 */

const SETTINGS = ['theme', 'tab'] as const;
type Setting = (typeof SETTINGS)[number];

/** The same prefix as in public/theme.js, which runs before this script. */
const PREFIX = 'stillsays-';

export function readSetting(name: Setting): string | undefined {
  try {
    return sessionStorage.getItem(PREFIX + name) ?? undefined;
  } catch {
    // Storage is refused in some private windows.
    return undefined;
  }
}

export function writeSetting(name: Setting, value: string): void {
  try {
    sessionStorage.setItem(PREFIX + name, value);
  } catch {
    // The page works without it.
  }
}

/**
 * Version 0.1.0 kept these two settings in localStorage, where they stayed
 * after the visit. They are removed by name, because other sites at the same
 * address share that storage, and listing its keys would read theirs as well.
 */
export function forgetOldSettings(): void {
  try {
    for (const name of SETTINGS) localStorage.removeItem(PREFIX + name);
  } catch {
    // Where storage is refused, nothing was kept either.
  }
}
