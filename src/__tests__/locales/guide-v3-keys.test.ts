import { describe, expect, it } from 'vitest';

const LANGS = ['en', 'ru', 'de', 'fr', 'id', 'es', 'pt', 'tr', 'ja', 'ar'] as const;

const KEYS = {
  'wizard.json': [
    'guide.lead',
    'guide.path.profile',
    'guide.path.account',
    'guide.path.accountAlt',
    'guide.path.info',
    'guide.path.export',
    'guide.dateRange.rest',
    'guide.finish',
    'guide.finishTime',
    'guide.screenshot',
    'guide.openInBrowser',
    'guide.alreadyRequested',
  ],
  'upload.json': [
    'request.duration',
    'request.returnedNote',
    'request.samePlace',
    'request.availableDownloads',
    'request.download',
    'request.downloadAgain',
    'request.password',
    'request.saveZip',
    'request.uploadZip',
    'request.uploadReturned',
    'request.findFileToggle',
    'request.findFile',
  ],
  'howto.json': ['cta.title', 'cta.subtitle', 'cta.button'],
} as const;

const bundles = import.meta.glob('/src/locales/*/{wizard,upload,howto}.json', {
  eager: true,
  import: 'default',
}) as Record<string, Record<string, unknown>>;

function read(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((acc, k) => (acc as Record<string, unknown> | undefined)?.[k], obj);
}

describe('guide v3 copy keys', () => {
  for (const lang of LANGS) {
    for (const [ns, paths] of Object.entries(KEYS)) {
      it(`${lang}/${ns} has every v3 key`, () => {
        const bundle = bundles[`/src/locales/${lang}/${ns}`];
        for (const p of paths) {
          const v = read(bundle, p);
          expect(typeof v, `${lang} ${ns} ${p}`).toBe('string');
          expect((v as string).length).toBeGreaterThan(0);
        }
      });
    }
  }
});
