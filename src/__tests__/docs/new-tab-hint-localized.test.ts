import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Screen readers on /ru, /id, … heard "(opens in new tab)" in English on every account row:
 * the hint was a literal in twenty places. It is `<NewTabHint />` now, which reads
 * `common:a11y.opensInNewTab`. /privacy and /terms are English-only routes (`routes.tsx`),
 * so their literal is correct and they are exempt.
 */
const ENGLISH_ONLY = new Set(['src/components/PrivacyPolicy.tsx', 'src/components/TermsOfService.tsx']);
const LITERAL = /opens in (a )?new tab/i;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** JSX and code only: comments describing the hint are not the hint. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('the new-tab hint is localized', () => {
  const root = process.cwd();
  const offenders = sources(join(root, 'src/components'))
    .concat(sources(join(root, 'src/pages')))
    .map(path => relative(root, path))
    .filter(path => !ENGLISH_ONLY.has(path))
    .filter(path => LITERAL.test(stripComments(readFileSync(join(root, path), 'utf8'))));

  it('no component outside the English-only pages hard-codes it', () => {
    expect(offenders).toEqual([]);
  });

  it('control: the pattern sees the literal it bans', () => {
    expect(LITERAL.test(stripComments('<span className="sr-only"> (opens in new tab)</span>'))).toBe(
      true
    );
  });

  it('every locale carries the translated hint', async () => {
    const bundles = import.meta.glob<Record<string, any>>('../../locales/*/common.json', {
      eager: true,
      import: 'default',
    });
    const { SUPPORTED_LANGUAGES } = await import('@/config/languages');
    for (const language of SUPPORTED_LANGUAGES) {
      const entry = Object.entries(bundles).find(([p]) => p.includes(`/${language}/`));
      expect(entry?.[1].a11y?.opensInNewTab, language).toBeTruthy();
    }
  });
});
