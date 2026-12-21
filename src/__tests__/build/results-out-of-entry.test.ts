import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * GH#292: `/results` and `/sample` live in route chunks, not in `app-*.js`.
 *
 * Every visitor of every page downloads the entry chunk, and ~85% of them are on mobile.
 * Until this change it carried the whole results stack (virtualizer, rows, follow-date line,
 * caveats) that none of `/`, `/upload` or the intent pages ever runs, and `perf:budget` had
 * 40 bytes of headroom left because of it.
 *
 * Moving a page to `lazy` is only half the change. The other half is that a reader who lands
 * directly on `/results` must not pay a module waterfall for it (the reason `8af34d1` made
 * every route static). vite-react-ssg, in its default `remix` router mode, writes a
 * `modulepreload` for the chunks a prerendered route rendered, so the route chunk downloads
 * in parallel with the entry. That is asserted here per page, because it is a property of the
 * build, not of our source: a library upgrade can drop it without any diff in this repository.
 *
 * Markers are string literals from the module named beside each, chosen because they survive
 * minification. Each carries its own control — it must occur in *some* built chunk — so a
 * renamed string fails here by name instead of turning "absent from the entry" into a pass.
 */
const dist = resolve(__dirname, '../../../dist');
const manifestPath = join(dist, '.vite/manifest.json');
const built = existsSync(join(dist, 'index.html')) && existsSync(manifestPath);

const MARKERS: Record<string, string> = {
  'AccountListSection.tsx': 'filters.openSheetWithCount',
  'AccountList.tsx': 'empty.filteredTitle',
  'AccountList.tsx (virtualizer)': 'measureElement',
  'StaleDatesHint.tsx': 'dates.staleHint',
  'SamplePage.tsx': 'Failed to generate sample data',
  // The legal pages joined them on 2026-11-14: their text is English prose of several KB that
  // only /privacy and /terms render, and the AGPL-3.0 licence section alone overran the budget.
  'PrivacyPolicy.tsx': 'You can audit exactly what the',
  'TermsOfService.tsx': '5.2 Trademarks',
  // Upload, intent, and 404 pages moved out of the entry chunk too: `/` pays for none of them.
  'UploadZone.tsx': 'panel.buttonPointer',
  'IntentPage.tsx': 'Other questions your export answers',
};

type ManifestChunk = {
  file: string;
  name?: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
};

describeDist(
  'results and sample are route chunks, preloaded only where they render (GH#292)',
  built,
  () => {
    const manifest = (): Record<string, ManifestChunk> =>
      JSON.parse(readFileSync(manifestPath, 'utf8'));
    const assets = join(dist, 'assets');
    const jsFiles = () => readdirSync(assets).filter(f => f.endsWith('.js'));
    const entryFile = () => {
      const entries = jsFiles().filter(f => /^app-.*\.js$/.test(f));
      expect(entries).toHaveLength(1);
      return entries[0];
    };
    const read = (file: string) => readFileSync(join(assets, file), 'utf8');
    const pageChunk = (page: string) => {
      const entries = manifest();
      const record =
        entries[`src/pages/${page}.tsx`] ??
        Object.values(entries).find(c => c.isDynamicEntry && c.name === page);
      expect(record, `${page} has no manifest record of its own, so it was inlined`).toBeDefined();
      return record!;
    };

    it.each([
      'ResultsPage',
      'SamplePage',
      'PrivacyPage',
      'TermsPage',
      'UploadPage',
      'IntentPage',
      'NotFoundPage',
    ])('%s is a dynamic entry of its own', page => {
      const record = pageChunk(page);
      expect(record.isDynamicEntry).toBe(true);
      expect(record.file).not.toBe(`assets/${entryFile()}`);
    });

    it.each(Object.entries(MARKERS))('%s left the entry chunk', (_module, marker) => {
      const holders = jsFiles().filter(f => read(f).includes(marker));
      // Control: the marker survived the build somewhere, so its absence below means something.
      expect(
        holders.length,
        `"${marker}" is in no built chunk — rename the marker`
      ).toBeGreaterThan(0);
      expect(holders).not.toContain(entryFile());
    });

    it.each([
      ['results.html', 'ResultsPage'],
      ['id/results.html', 'ResultsPage'],
      ['sample.html', 'SamplePage'],
      ['privacy.html', 'PrivacyPage'],
      ['terms.html', 'TermsPage'],
      ['upload.html', 'UploadPage'],
      ['id/upload.html', 'UploadPage'],
      ['who-doesnt-follow-me-back.html', 'IntentPage'],
    ])('%s preloads its route chunk, so a direct load pays no waterfall', (html, page) => {
      const href = `/${pageChunk(page).file}`;
      const doc = readFileSync(join(dist, html), 'utf8');
      expect(doc).toContain(`<link rel="modulepreload" crossorigin href="${href}">`);
    });

    /** Every chunk a page imports statically, transitively: the route loads these at once. */
    const staticClosure = (page: string): Set<string> => {
      const all = manifest();
      const seen = new Set<string>();
      const walk = (key: string) => {
        for (const dep of all[key]?.imports ?? []) {
          if (seen.has(dep)) continue;
          seen.add(dep);
          walk(dep);
        }
      };
      walk(`src/pages/${page}.tsx`);
      return seen;
    };

    it.each([
      ['results.html', 'ResultsPage'],
      ['id/results.html', 'ResultsPage'],
      ['sample.html', 'SamplePage'],
    ])('%s preloads nothing the route only loads on demand', (html, page) => {
      // vite-react-ssg walks dynamicImports too; `dropDynamicOnlyPreloads` strips them. Left in,
      // the export dialog, paywall and licence dialog cost a direct /results load 136 ms of LCP.
      // Locale chunks are dynamic entries too, and are preloaded on purpose by
      // `localeChunkHrefs` (locale-preload.test.ts), so they are not on demand here.
      // A chunk the page imports statically is not on demand even when another page imports
      // it lazily: ResultsSkeleton is a dynamic entry because UploadPage warms it for the
      // upload hand-off, and /results and /sample render it on their first frame.
      const eager = staticClosure(page);
      const onDemand = Object.entries(manifest()).filter(
        ([key, chunk]) =>
          chunk.isDynamicEntry &&
          !key.startsWith('src/pages/') &&
          !key.startsWith('_locale-') &&
          !key.startsWith('src/locales/bundle-') &&
          !chunk.file.startsWith('assets/UploadPage-') &&
          !eager.has(key)
      );
      // Control: such chunks exist, so "none is preloaded" is not vacuous. Matched by file, not by
      // key: once the report builder imports modules the dialog also imports, the dialog's chunk is
      // shared and the manifest keys it `_ExportDialog-<hash>.js` instead of its source path.
      expect(onDemand.some(([, chunk]) => /\/ExportDialog-[\w-]+\.js$/.test(chunk.file))).toBe(
        true
      );
      const doc = readFileSync(join(dist, html), 'utf8');
      for (const [key, chunk] of onDemand) expect(doc, key).not.toContain(chunk.file);
    });

    it.each(['index.html', 'upload.html', 'id/upload.html', 'privacy.html'])(
      '%s does not preload the results chunk',
      html => {
        const doc = readFileSync(join(dist, html), 'utf8');
        // Control: the page does carry preloads, so the absence is not a missing <head>.
        expect(doc).toContain('rel="modulepreload"');
        expect(doc).not.toContain(pageChunk('ResultsPage').file);
      }
    );
  }
);
