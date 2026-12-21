/** The script of every page. The large parts, the engine and the readers, are in the worker. */

import { dropEmptyStore } from '../translate/download.ts';
import { startCheckPage } from './check-page.ts';
import { startEvidencePage } from './evidence-page.ts';
import { forgetOldSettings } from './settings.ts';
import { startOfflineChoice, startThemeSwitch, watchOfflineCopy } from './site.ts';

/** The page for wrong addresses is served at any address, but this script always sits in the folder of the site. */
const root = new URL('./', import.meta.url).href;

// Version 0.1.0 kept the settings after the visit, and made an empty store for models wherever it offered a translation.
forgetOldSettings();
void dropEmptyStore(() => globalThis.caches);
startThemeSwitch();
const { page } = document.body.dataset;
if (page === 'check') startCheckPage();
if (page === 'evidence') void startEvidencePage();
const copy = watchOfflineCopy(root);
if (page === 'about') void startOfflineChoice(root, copy);
