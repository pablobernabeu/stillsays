/** The script of every page. The large parts, the engine and the readers, are in the worker. */

import { startCheckPage } from './check-page.ts';
import { startEvidencePage } from './evidence-page.ts';
import { startOfflineCopy, startThemeSwitch } from './site.ts';

startThemeSwitch();
const { page } = document.body.dataset;
if (page === 'check') startCheckPage();
if (page === 'evidence') void startEvidencePage();
void startOfflineCopy();
