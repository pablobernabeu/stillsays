import { defineConfig } from '@playwright/test';

// The path is the one at which the site is published, because the page for wrong addresses relies on it.
const SITE = 'http://127.0.0.1:4321/stillsays/';

export default defineConfig({
  testDir: 'e2e',
  // The translation needs about 200 MB, so one browser at a time is enough.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env['CI']),
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: SITE,
    // Outside continuous integration, the installed Chrome saves a download.
    channel: process.env['CI'] ? undefined : 'chrome',
    viewport: { width: 1280, height: 800 },
    locale: 'en-GB',
    // Only offline.spec.ts uses the offline copy. Elsewhere it would hide the files under test.
    serviceWorkers: 'block',
  },
  webServer: {
    command: `node scripts/build.ts && node scripts/serve.ts --port ${new URL(SITE).port}`,
    url: SITE,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
