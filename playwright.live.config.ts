import { defineConfig } from '@playwright/test';

/**
 * The same browser checks against the deployed site: `npm run test:e2e:live`.
 * SITE_URL points it elsewhere, for example at a local preview.
 */
const SITE = process.env.SITE_URL ?? 'https://safeunfollow.app';

/**
 * Only the site's exact host is reachable, so ads and analytics never see this visit, the
 * collector on a subdomain included. A proxy script decides, because it covers pages, workers
 * and the service worker alike, keeps the HTTP cache on (request interception switches it
 * off), and works on a machine that itself reaches the network through a proxy, where name
 * resolution rules would not apply. Everything else goes to a port nothing listens on.
 */
function onlyTheSite(): string {
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  const route = proxy ? `PROXY ${new URL(proxy).host}` : 'DIRECT';
  const host = JSON.stringify(new URL(SITE).hostname);
  const script = `function FindProxyForURL(url, host) {
    return host === ${host} ? ${JSON.stringify(route)} : 'PROXY 127.0.0.1:1';
  }`;
  const encoded = Buffer.from(script).toString('base64');
  return `data:application/x-ns-proxy-autoconfig;base64,${encoded}`;
}

export default defineConfig({
  testDir: './e2e',
  testMatch: 'live.spec.ts',
  fullyParallel: true,
  // No retries on purpose: a page that comes alive only on the second try is the defect.
  retries: 0,
  workers: 2,
  // Room for dead visits: each one waits out its own timeout, and all of them are counted.
  timeout: 600_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL: SITE,
    trace: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    launchOptions: { args: [`--proxy-pac-url=${onlyTheSite()}`] },
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
