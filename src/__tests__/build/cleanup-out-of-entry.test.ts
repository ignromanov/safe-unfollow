import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * v1.9 · Cleanup Queue & Daily Quota: the queue UI, return-triage sheet,
 * daily-pace dialog, `useCleanupQueue` hook, `marks-db.ts`, and
 * `cleanup-events.ts` emitters live in lazy `/results` chunks, never in
 * `app-*.js` (which every visitor downloads on `/`, `/upload`, and intent
 * pages).
 *
 * Why we test payload property keys (`from_queue`, `is_young_account`) and
 * module-unique strings rather than the `AnalyticsEvents.CLEANUP_MARK` /
 * `CLEANUP_QUOTA_REACHED` values: `AnalyticsEvents` in `stats/constants.ts`
 * is a single shared object literal imported by `events.ts` in the entry chunk
 * (and closed by `event-property-allowlist.test.ts`), so Rollup emits the enum
 * dictionary into `app-*.js` (just as it does for `PRO_VISIT`). The emitter
 * functions themselves — and their payload keys — live strictly in the lazy
 * results chunk.
 *
 * Likewise, `MARKS_DATABASE` (`'safeunfollow-marks-v1'`) is intentionally kept
 * as a 21-byte literal in `useDataManagement.ts` inside the entry chunk so
 * offline fallback `indexedDB.deleteDatabase` can delete saved cleanup marks
 * when lazy chunks fail to load; `marks-db.ts` itself stays in its own lazy
 * chunk (`marks-db-*.js`).
 *
 * Each marker carries its own control — it must appear in *some* built chunk so
 * a rename fails loudly instead of turning "absent from entry" into a pass.
 */
const dist = resolve(__dirname, '../../../dist');
const built = existsSync(join(dist, 'index.html'));

const MARKERS: Record<string, string> = {
  'cleanup-events.ts (markSummary)': 'from_queue',
  'cleanup-events.ts (quotaReached)': 'is_young_account',
  'useCleanupQueue.ts': 'su-cleanup-notice-inapp-dismissed',
  'CleanupQueueCard.tsx': 'cleanup.queue.heading',
  'CleanupReturnSheet.tsx': 'cleanup.returnSheet.title',
  'CleanupPaceDialog.tsx': 'cleanup.paceDialog.title',
  'marks-db.ts': 'Marks database upgrade blocked',
};

describeDist('cleanup queue and telemetry stay out of the entry chunk', built, () => {
  const assets = join(dist, 'assets');
  const jsFiles = () => readdirSync(assets).filter(f => f.endsWith('.js'));
  const read = (file: string) => readFileSync(join(assets, file), 'utf8');
  const entryFile = () => {
    const entries = jsFiles().filter(f => /^app-.*\.js$/.test(f));
    expect(entries).toHaveLength(1);
    return entries[0];
  };

  it.each(Object.entries(MARKERS))('%s ships in a lazy chunk, not app-*.js', (_source, marker) => {
    const holders = jsFiles().filter(file => read(file).includes(marker));
    expect(
      holders.length,
      `"${marker}" is in no built chunk — check the marker string`
    ).toBeGreaterThan(0);
    expect(holders).not.toContain(entryFile());
  });
});
