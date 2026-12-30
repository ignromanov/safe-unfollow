/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '@/config/languages';

type Tree = { [key: string]: string | Tree };

const FILES = import.meta.glob<Tree>('../../locales/*/*.json', { eager: true, import: 'default' });

const flatten = (tree: Tree, prefix: string): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`)
  );

const copyOf = (lang: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries(FILES)
      .filter(([path]) => path.includes(`/locales/${lang}/`))
      .flatMap(([path, tree]) => flatten(tree, `${path.split('/').pop()!.replace('.json', '')}:`))
  );

// The guide holds the label Instagram shows for its "All time" date range.
const LABEL_KEY = 'wizard:guide.dateRange.to';

// Derived from en, so new copy that names the option is gated without editing this file.
const en = copyOf('en');
const KEYS = Object.keys(en).filter(k => k !== LABEL_KEY && en[k].includes(en[LABEL_KEY]));

describe('the "All time" option has one name per language', () => {
  it('finds the on-page caveats and the report caveats', () => {
    expect(KEYS).toEqual(
      expect.arrayContaining([
        'results:caveat.truncated.followers.body',
        'results:caveat.truncated.following.body',
        'results:export.report.caveat.truncatedFollowers',
        'results:export.report.caveat.truncatedFollowing',
      ])
    );
  });

  it.each(SUPPORTED_LANGUAGES)('%s names it as the guide does', lang => {
    const copy = copyOf(lang);
    const label = copy[LABEL_KEY];
    expect(label).toMatch(/\S/);
    expect(KEYS.filter(k => !copy[k]?.includes(label))).toEqual([]);
  });

  // The body is also shown on /cleanup, which has no counts, so nothing may follow the advice.
  it.each(SUPPORTED_LANGUAGES)('%s ends the on-page caveats with that advice', lang => {
    const copy = copyOf(lang);
    for (const file of ['followers', 'following']) {
      const sentences = copy[`results:caveat.truncated.${file}.body`]!.split(/(?<=[.。!?؟])\s*/);
      expect(sentences.filter(Boolean).at(-1)).toContain(copy[LABEL_KEY]);
    }
  });

  // The notice sends the reader to the setting, so it uses the names the guide and the list use.
  it.each(SUPPORTED_LANGUAGES)('%s names the setting and the list in the notice', lang => {
    const copy = copyOf(lang);
    const body = copy['results:caveat.truncated.notice.body'];
    expect(body).toContain(copy['wizard:guide.dateRange.label']);
    expect(body).toContain(copy['wizard:guide.dateRange.from']);
    expect(body).toContain(copy['results:badges.notFollowingBack']);
    expect(copy['results:caveat.truncated.paywall']).toContain(
      copy['results:badges.notFollowingBack']
    );
  });
});
