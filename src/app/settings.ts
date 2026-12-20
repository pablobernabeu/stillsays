/**
 * The two things that the page remembers between visits: the theme and the
 * tab. Nothing about a document is ever kept.
 */

type Setting = 'theme' | 'tab';

/** The same prefix as in public/theme.js, which runs before this script. */
const PREFIX = 'stillsays-';

export function readSetting(name: Setting): string | undefined {
  try {
    return localStorage.getItem(PREFIX + name) ?? undefined;
  } catch {
    // Storage is refused in some private windows.
    return undefined;
  }
}

export function writeSetting(name: Setting, value: string): void {
  try {
    localStorage.setItem(PREFIX + name, value);
  } catch {
    // The page works without it.
  }
}
