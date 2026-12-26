import { readFile } from 'node:fs/promises';
import type { Page, Response } from '@playwright/test';
import {
  LANGUAGES,
  type Language,
  listButton,
  listedAccounts,
  prefixOf,
  text,
  themeButton,
  waitForUploadInput,
} from './app';
import { EXPECTED, exportZip } from './export-zip';
import { expect, test } from './fixtures';

// `/upload?step=2` is deliberately not visited: a direct load of it fails hydration today
// (#461). Add it here when that is fixed.

async function upload(page: Page, lang: Language) {
  await page.goto(`${prefixOf(lang)}/upload`);
  const input = await waitForUploadInput(page, lang);
  await input.setInputFiles({
    name: 'synthetic-export.zip',
    mimeType: 'application/zip',
    buffer: await exportZip(),
  });
  await expect(page).toHaveURL(new RegExp(`${prefixOf(lang)}/results$`));
}

async function expectDirection(page: Page, lang: Language) {
  const rtl = lang === 'ar';
  await expect(page.getByRole('main')).toHaveCSS('direction', rtl ? 'rtl' : 'ltr');
  // Layout, not only the attribute: the logo sits on the side reading starts from.
  const logo = page.getByRole('link', { name: text(lang, 'common', 'header.logoAria') });
  const box = await logo.first().boundingBox();
  const middle = (page.viewportSize()?.width ?? 0) / 2;
  if (rtl) expect(box?.x).toBeGreaterThan(middle);
  else expect(box?.x).toBeLessThan(middle);
}

for (const lang of LANGUAGES) {
  test.describe(lang, () => {
    test.use({ locale: lang });

    test('should upload an export, filter the results and download them', async ({ page }) => {
      await upload(page, lang);
      await expectDirection(page, lang);

      // The page opens on "Not following back".
      await expect.poll(() => listedAccounts(page)).toEqual(EXPECTED.notFollowingBack);

      const filter = listButton(page, lang, 'notFollowedBack', EXPECTED.notFollowedBack.length);
      await filter.click();
      await expect(filter).toHaveAttribute('aria-current', 'true');
      await expect.poll(() => listedAccounts(page)).toEqual(EXPECTED.notFollowedBack);

      await page.getByRole('button', { name: text(lang, 'results', 'export.trigger') }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: text(lang, 'results', 'export.dialog.csv') }).check();
      const downloading = page.waitForEvent('download');
      await dialog
        .getByRole('button', { name: text(lang, 'results', 'export.dialog.download'), exact: true })
        .click();
      const download = await downloading;
      expect(download.suggestedFilename()).toMatch(/^safeunfollow-\d{4}-\d{2}-\d{2}\.csv$/);
      const csv = await readFile(await download.path(), 'utf-8');
      const [header, ...rows] = csv.trim().split('\n');
      expect(header).toMatch(/^username,href,/);
      expect(rows.map(row => row.split(',')[0]).sort()).toEqual(EXPECTED.notFollowedBack);
    });

    test('should answer a press on every repeat visit from the cache', async ({ page }) => {
      await upload(page, lang);
      // The service worker controls the page from here; the next loads fill its cache.
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);

      for (const route of ['/', '/upload', '/results']) {
        const address = `${prefixOf(lang)}${route}`.replace(/(.)\/$/, '$1');
        await page.goto(address);

        for (let visit = 1; visit <= 4; visit++) {
          const fromWorker: string[] = [];
          const record = (response: Response) => {
            if (response.fromServiceWorker()) fromWorker.push(new URL(response.url()).pathname);
          };
          page.on('response', record);
          await page.reload();

          await expectPressAnswered(page, lang, `${address}, visit ${visit}`);
          // The stored export is still read back.
          if (route === '/results') {
            await expect.poll(() => listedAccounts(page)).toEqual(EXPECTED.notFollowingBack);
          }
          page.off('response', record);

          // Proof that this was a cached visit: the entry script came from the worker.
          expect(fromWorker.some(file => /^\/assets\/app-.*\.js$/.test(file))).toBe(true);
          const cached = await page.evaluate(async () => {
            const script = document.querySelector<HTMLScriptElement>('script[src^="/assets/app-"]');
            return script ? Boolean(await caches.match(script.src, { ignoreVary: true })) : false;
          });
          expect(cached).toBe(true);
        }
      }
    });
  });
}

/**
 * Presses the theme button until the choice is stored: only React's click handler stores it.
 * A press before hydration is lost, so it is repeated; a dead page never stores anything.
 */
async function expectPressAnswered(page: Page, lang: Language, visit: string) {
  const stored = () => page.evaluate(() => localStorage.getItem('theme'));
  const before = await stored();
  await expect(async () => {
    await themeButton(page, lang).click();
    expect(await stored(), visit).not.toBe(before);
  }).toPass({ timeout: 10_000, intervals: [200, 500, 1000] });
}

test('should keep every outside request from leaving the browser', async ({
  page,
  context,
  watch,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));

  // Controls for the block itself: a request from the page and one from the service worker.
  const attempt = () =>
    fetch('https://example.com/probe', { mode: 'no-cors' }).then(
      () => 'reached',
      () => 'blocked'
    );
  expect(await page.evaluate(attempt)).toBe('blocked');
  expect(await worker.evaluate(attempt)).toBe('blocked');
  await expect
    .poll(() => watch.outside.get('https://example.com/probe'))
    // The second is what a machine that reaches the network through a local proxy reports.
    .toMatch(/^net::ERR_(NAME_NOT_RESOLVED|PROXY_CONNECTION_FAILED)$/);
});
