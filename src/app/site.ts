/** What all pages share: the theme switch and the copy that works offline. */

import { el, need } from './dom.ts';
import * as say from './messages.ts';
import { canKeepCopy, copyIsWhole, keepCopy, removeCopy, settleCopy, TAKE_OVER, type OfflineTools } from './offline-copy.ts';
import { writeSetting } from './settings.ts';

export function startThemeSwitch(): void {
  const button = need<HTMLButtonElement>('.theme-switch');
  const root = document.documentElement;
  const isDark = (): boolean => root.dataset['theme'] === 'dark';
  const label = (): void => {
    button.textContent = say.themeButton(isDark());
  };
  button.addEventListener('click', () => {
    root.dataset['theme'] = isDark() ? 'light' : 'dark';
    writeSetting('theme', root.dataset['theme']);
    label();
  });
  // public/theme.js follows a change in the system's own setting.
  new MutationObserver(label).observe(root, { attributeFilter: ['data-theme'] });
  label();
  button.hidden = false;
}

/** Asks the waiting version to take over, and loads the page again once it has. */
function offerNewVersion(waiting: ServiceWorker): void {
  const reload = (): void => {
    // A version that made the removed copy again takes over without being asked, so the page has only to load again.
    if (waiting.state !== 'installed') return location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    waiting.postMessage(TAKE_OVER);
  };
  need('body').append(
    el(
      'div',
      { class: 'new-version', role: 'status' },
      el('p', {}, say.newVersion()),
      el('button', { type: 'button', class: 'button', on: { click: reload } }, say.reloadNow()),
    ),
  );
}

/** Where storage is refused, some browsers throw an error when the property is read. */
function reach<T>(get: () => T): T | undefined {
  try {
    return get();
  } catch {
    return undefined;
  }
}

const offlineTools = (root: string): OfflineTools => ({
  // Both are missing where the browser cannot keep a copy.
  workers: reach(() => navigator.serviceWorker as ServiceWorkerContainer | undefined),
  caches: reach(() => globalThis.caches as CacheStorage | undefined),
  root,
});

/**
 * Watches the copy for a new version if the visitor kept one, and returns it.
 * A copy that version 0.1.0 kept without asking is removed instead. Without a
 * copy, nothing is registered, so a visit stores nothing.
 */
export async function watchOfflineCopy(root: string): Promise<ServiceWorkerRegistration | undefined> {
  const registration = await settleCopy(offlineTools(root));
  if (!registration) return undefined;
  const watch = (worker: ServiceWorker | null): void => {
    worker?.addEventListener('statechange', () => {
      // Without a controller, the copy is new and nothing is replaced.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerNewVersion(worker);
    });
  };
  if (registration.waiting && navigator.serviceWorker.controller) offerNewVersion(registration.waiting);
  watch(registration.installing);
  registration.addEventListener('updatefound', () => watch(registration.installing));
  // The browser looks for a new version when the worker serves a page, but not when a reload bypasses the worker.
  registration.update().catch(() => undefined);
  return registration;
}

/**
 * The buttons on the About page that keep the copy and remove it. Both stay
 * in the page and one of them is hidden, so that the focus can pass from the
 * one that was pressed to the other. The copy is the one that
 * watchOfflineCopy returns, so that a copy kept without asking is removed
 * before the visitor can ask for one.
 *
 * The page reports the copy as kept, and offers to remove it, only while the
 * copy holds the site's first page. The browser may have stopped the worker
 * while it made its copy, and the page that asked may have been closed before
 * its limit. Such a worker is left to the next press of the button that keeps
 * the copy, which makes the copy whole or removes it, because the page cannot
 * tell it from a worker that is making the copy for another tab.
 */
export async function startOfflineChoice(root: string, copy: Promise<ServiceWorkerRegistration | undefined>): Promise<void> {
  const place = document.querySelector<HTMLElement>('.offline-copy');
  if (!place) return;
  const tools = offlineTools(root);
  const status = el('p', { role: 'status' });
  place.replaceChildren(status);
  if (!canKeepCopy(tools)) {
    status.textContent = say.copyUnavailable();
    place.hidden = false;
    return;
  }

  const keep = el('button', { type: 'button', class: 'button' }, say.keepCopyButton());
  const remove = el('button', { type: 'button', class: 'button' }, say.removeCopyButton());
  const show = (kept: boolean, text: string): void => {
    const focused = document.activeElement === keep || document.activeElement === remove;
    keep.hidden = kept;
    remove.hidden = !kept;
    status.textContent = text;
    if (focused) (kept ? remove : keep).focus();
  };
  // One flag for both buttons, and only one of them shown, so that keeping and removing the copy never overlap.
  let busy = false;
  const run = async <T>(button: HTMLButtonElement, during: string, work: () => Promise<T>, after: (done: T) => void): Promise<void> => {
    if (busy) return;
    busy = true;
    button.setAttribute('aria-disabled', 'true');
    status.textContent = during;
    const done = await work();
    button.removeAttribute('aria-disabled');
    busy = false;
    after(done);
  };
  keep.addEventListener('click', () => {
    void run(keep, say.copyKeeping(), () => keepCopy(tools), (outcome) => show(outcome === 'kept', say.keepOutcome(outcome)));
  });
  remove.addEventListener('click', () => {
    void run(remove, say.copyRemoving(), () => removeCopy(tools), (done) => show(!done, done ? say.copyRemoved() : say.copyNotRemoved()));
  });

  // Without a registration, the page lists no caches.
  const kept = (await copy) !== undefined && (await copyIsWhole(tools));
  show(kept, kept ? say.copyKept() : say.copyNone());
  place.append(keep, remove);
  place.hidden = false;
}
