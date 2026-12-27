import { test as base, expect } from '@playwright/test';

export interface Watch {
  /** Uncaught errors (a hydration mismatch is one) and console errors. */
  errors: string[];
  /** Outside requests the browser tried, as `url -> outcome`. */
  outside: Map<string, string>;
}

/** Any host but the site under test, its own subdomains included. */
export function isOutside(url: string, site: string): boolean {
  if (!/^(https?|wss?):/.test(url)) return false;
  return new URL(url).hostname !== new URL(site).hostname;
}

/** Every test fails on a page error, a console error or an outside request that got through. */
export const test = base.extend<{ watch: Watch }>({
  watch: [
    async ({ context, baseURL }, use) => {
      if (!baseURL) throw new Error('The config must set baseURL');
      const watch: Watch = { errors: [], outside: new Map() };

      context.on('weberror', error => {
        watch.errors.push(`uncaught: ${error.error().stack ?? error.error().message}`);
      });
      context.on('console', message => {
        if (message.type() !== 'error') return;
        const { url } = message.location();
        // The one expected noise: an outside resource the browser was told not to reach.
        if (isOutside(url, baseURL) && message.text().startsWith('Failed to load resource')) return;
        watch.errors.push(`console: ${message.text()} (${url})`);
      });
      context.on('request', request => {
        if (isOutside(request.url(), baseURL)) watch.outside.set(request.url(), 'pending');
      });
      context.on('requestfailed', request => {
        const url = request.url();
        if (isOutside(url, baseURL))
          watch.outside.set(url, request.failure()?.errorText ?? 'failed');
      });
      context.on('response', response => {
        if (isOutside(response.url(), baseURL)) watch.outside.set(response.url(), 'answered');
      });

      await use(watch);

      expect(watch.errors, 'page errors and console errors').toEqual([]);
      const reached = [...watch.outside].filter(([, outcome]) => outcome === 'answered');
      expect(reached, 'outside requests that got an answer').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
