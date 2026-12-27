import { defineConfig } from '@playwright/test';

/**
 * Browser smoke test against the built site. Build first (`npm run build`), then
 * `npm run test:e2e`; the config starts the preview server itself.
 */
const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  // The live site has its own config, playwright.live.config.ts.
  testIgnore: 'live.spec.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // No retries on purpose: a page that comes alive only on the second try is the defect.
  retries: 0,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    launchOptions: {
      // The test sends nothing outside. Set on the browser, so it covers pages, workers
      // and the service worker alike, and does not switch off the HTTP cache the way
      // request interception does. Only the name `localhost` is left resolvable: a proxy
      // on 127.0.0.1 is then unreachable too. The last smoke test checks the block.
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'],
    },
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
