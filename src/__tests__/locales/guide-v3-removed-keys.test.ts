import { describe, expect, it } from 'vitest';

const LANGS = ['en', 'ru', 'de', 'fr', 'id', 'es', 'pt', 'tr', 'ja', 'ar'] as const;

const REMOVED: Record<string, string[]> = {
  wizard: ['guide.steps.openExport.app', 'guide.steps.openExport.both', 'guide.steps.dateRange'],
  // The desktop common-error card went with the one-control upload page (2026-12-21).
  upload: [
    'request.where',
    'request.email',
    'request.phone',
    'errors.commonTitle',
    'errors.commonHint',
    'errors.learnFix',
    // The one upload panel replaced the drop area, the tap button and the parse tips (2026-12-21).
    'zone.jsonShort',
    'zone.seeGuide',
    'zone.notSureLink',
    'zone.orBrowse',
    'zone.tapToSelect',
    'zone.notZipWarning',
    'zone.processingHint',
    'request.hide',
    'loadingTips',
  ],
  howto: ['important'],
};

const BUNDLES = import.meta.glob<Record<string, unknown>>(
  '../../locales/*/{wizard,upload,howto}.json',
  { eager: true, import: 'default' }
);

function has(obj: unknown, path: string): boolean {
  let node = obj as Record<string, unknown> | undefined;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) return false;
    node = node[part] as Record<string, unknown>;
  }
  return true;
}

describe('keys retired by the v3 guide', () => {
  for (const [namespace, keys] of Object.entries(REMOVED)) {
    it.each(LANGS)(`${namespace}.json carries none of them in %s`, language => {
      const entry = BUNDLES[`../../locales/${language}/${namespace}.json`];
      expect(entry).toBeDefined();
      for (const key of keys) expect(has(entry, key), key).toBe(false);
    });
  }
});
