import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { READY_MADE_LISTS } from '@/lib/results/ready-made';
import en from '@/locales/en/results.json';
import { describe, expect, it } from 'vitest';

type Texts = Record<string, string>;
interface ReadyMadeCopy {
  group: string;
  name: Texts;
  chip: Texts;
  standalone: Texts;
  headline: Texts;
}

const bundles = import.meta.glob<{ default: { lists: { readyMade: ReadyMadeCopy } } }>(
  '/src/locales/*/results.json',
  { eager: true }
);
const copyOf = (lang: string) =>
  bundles[`/src/locales/${lang}/results.json`]!.default.lists.readyMade;
const ids = READY_MADE_LISTS.map(list => list.id);
const flat = (copy: ReadyMadeCopy) =>
  Object.entries(copy).flatMap(([part, value]) =>
    typeof value === 'string'
      ? [[part, value] as const]
      : Object.entries(value).map(([key, text]) => [`${part}.${key}`, text] as const)
  );

describe.each(SUPPORTED_LANGUAGES)('ready-made lists in %s', lang => {
  const copy = copyOf(lang);
  const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;

  it('should have a name, a button and a headline in every form of the number', () => {
    expect(Object.keys(copy.name).sort()).toEqual([...ids].sort());
    expect(Object.keys(copy.chip).sort()).toEqual([...ids].sort());
    const headlines = ids.flatMap(id => forms.map(form => `${id}_${form}`));
    expect(Object.keys(copy.headline)).toEqual(expect.arrayContaining(headlines));
    expect(Object.keys(copy.standalone).sort()).toEqual(['followedLast30d', 'followedOver5y']);
    expect(flat(copy).filter(([, text]) => text.trim() === '')).toEqual([]);
  });

  it('should show the number in every headline', () => {
    for (const text of Object.values(copy.headline)) expect(text).toContain('{{count, number}}');
  });

  it.skipIf(lang === 'en')('should have nothing left in English', () => {
    const english = new Map(flat(en.lists.readyMade));
    expect(flat(copy).filter(([key, text]) => english.get(key) === text)).toEqual([]);
  });
});
