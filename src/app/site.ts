/** What all pages share: the theme switch and the copy that works offline. */

import { el, need } from './dom.ts';
import * as say from './messages.ts';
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
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    waiting.postMessage('take-over');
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

export async function startOfflineCopy(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('service-worker.js');
    const watch = (worker: ServiceWorker | null): void => {
      worker?.addEventListener('statechange', () => {
        // Without a controller this is the first visit, and nothing is replaced.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerNewVersion(worker);
      });
    };
    if (registration.waiting && navigator.serviceWorker.controller) offerNewVersion(registration.waiting);
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
  } catch {
    // The page works without an offline copy.
  }
}
