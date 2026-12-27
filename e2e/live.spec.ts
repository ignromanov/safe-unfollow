import type { Page } from '@playwright/test';
import { expectPressAnswered, listedAccounts, waitForUploadInput } from './app';
import { EXPECTED, exportZip } from './export-zip';
import { expect, test } from './fixtures';

// Runs against the deployed site, which can be older than this checkout. It therefore relies
// only on what rarely changes: the upload field, the theme button and the handles in the list.
// `/upload?step=2` is left out: a direct load of it fails hydration today (#461).

const VISITS = 20;

/** Opens the page as a returning visitor does: a new navigation, with everything cached. */
async function visit(page: Page, route: string) {
  await page.goto('about:blank');
  await page.goto(route);
}

/**
 * Whether the open page's entry script is in the cache. `fromServiceWorker()` alone does not say:
 * it is also true for a script the worker has just downloaded.
 */
function entryIsStored(page: Page) {
  return page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[src^="/assets/app-"]');
    return script ? Boolean(await caches.match(script.src, { ignoreVary: true })) : false;
  });
}

test.beforeEach(async ({ context, page, watch }) => {
  // The block has to hold before the site is opened. The error has to be the dead port's:
  // any other one would mean that something else stopped the request.
  const probe = await context.newPage();
  await expect(probe.goto('https://example.com/')).rejects.toThrow('ERR_PROXY_CONNECTION_FAILED');
  await probe.close();
  watch.outside.clear();

  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
});

for (const route of ['/', '/upload', '/results']) {
  test(`should answer a press on ${VISITS} repeat visits to ${route}`, async ({ page }) => {
    if (route === '/results') {
      await page.goto('/upload');
      const input = await waitForUploadInput(page, 'en');
      await input.setInputFiles({
        name: 'synthetic-export.zip',
        mimeType: 'application/zip',
        buffer: await exportZip(),
      });
      await expect(page).toHaveURL(/\/results$/);
    }

    // Every visit is counted, so that a failure says how often it happens.
    const dead: string[] = [];
    const cached = new Set<number>();
    let n = 0;
    let stored = false;
    page.on('response', response => {
      const isEntry = /^\/assets\/app-.*\.js$/.test(new URL(response.url()).pathname);
      if (isEntry && stored && response.fromServiceWorker()) cached.add(n);
    });
    for (n = 1; n <= VISITS; n++) {
      try {
        // Asked before leaving: in the cache already, so the worker answers from it.
        stored = await entryIsStored(page);
        await visit(page, route);
        await expectPressAnswered(page, 'en', `${route}, visit ${n}`);
        if (route === '/results') {
          await expect
            .poll(() => listedAccounts(page))
            .toEqual(expect.arrayContaining(EXPECTED.notFollowingBack));
        }
      } catch (error) {
        dead.push(`visit ${n}: ${(error as Error).message.split('\n')[0]}`);
      }
    }
    expect(dead, `failed visits to ${route}, out of ${VISITS}`).toEqual([]);
    // Proof that these were cached visits. The first may still be filling the cache.
    expect(cached.size, 'visits served from the cache').toBeGreaterThanOrEqual(VISITS - 1);
  });
}
