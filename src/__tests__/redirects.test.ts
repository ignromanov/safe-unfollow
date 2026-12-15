import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';

import { readHeaderRules, readRedirectRules } from '../../scripts/static-config';

/**
 * The whole SEO value of the wizard route removal (GH#102, PR 3) rests on hand-written
 * rules in `public/_redirects` (they were four regex rules in `vercel.json` until the move to
 * Cloudflare, whose redirect grammar has no alternation groups, so each locale is now its own
 * line). How many of the 90 removed addresses Google still holds is not derivable from this
 * repository, so no number is claimed here — what is certain is that a rule which silently
 * stops matching turns every address it covered into a live 404 with every gate green.
 *
 * Same idiom, and the same reason, as `csp.test.ts` one file over: this
 * config is enforced only by a deploy, so a defect in it is invisible to
 * `code:check`, to the type checker and to every other suite here.
 *
 * The specific rot surface is the locale list. The per-locale lines are a HAND
 * COPY of `SUPPORTED_LANGUAGES` minus `en`. Add an eleventh locale to
 * `src/config/languages.ts` and `/xx/wizard` 404s forever, because the sitemap
 * generator, the route table and the prerender count all derive from that
 * constant and this file does not. That is not a hypothetical class in this
 * repo — it was realised once in `api/og.ts`, whose own locale table had lost
 * `fr` and still carried the retired `hi` (GH#87).
 *
 * ⛔ That copy was resolved by DELETING the file rather than repairing the list,
 * and the reason generalises. Nothing pointed at the endpoint: `69e34ee` unwired
 * it in January over a `@vercel/og` x Vite incompatibility and shipped a static
 * `og-image.png`, which `index.html` served for all ten locales, because
 * `vite/ssg-meta-injector.ts` wrote the same `og:image` URL for every route (it does
 * rewrite the tag; it never had a locale input). Repairing the list
 * would have turned a gate green over a surface that renders nothing, reading as
 * "the per-locale cards are correct" — the opposite of the truth. The locale list
 * below is different in the way that decides it: it is live, so it is gated here
 * rather than deleted.
 */

const ROOT = resolve(__dirname, '../..');

const redirects = readRedirectRules(ROOT);
const headers = readHeaderRules(ROOT);

/**
 * Redirect RULES about the removed routes. Deliberately matched on `/wizard/`
 * or a `/wizard` that ends the pattern, so the asset cache-header rule
 * (`/wizard/step-*`, a hyphen) can never be swept in here — the
 * hyphen-versus-slash separation is what keeps 40 files in `public/wizard/`
 * from being redirected away, and a test that blurred it would stop being able
 * to see the difference.
 */
const wizardRedirects = redirects.filter(rule => /\/wizard(\/|$)/.test(rule.source));

/** The locales the redirect rules must name: every supported language but the default. */
const LOCALIZED = SUPPORTED_LANGUAGES.filter(lang => lang !== 'en');

/** The locale prefix of a source, or null for the English rules. */
function localeOf(source: string): string | null {
  const match = /^\/([a-z]{2})\/wizard/.exec(source);
  return match ? match[1]! : null;
}

describe('_redirects wizard redirects', () => {
  it('declares exactly the two shapes for the root and for every non-default locale', () => {
    // Two shapes (`/wizard`, `/wizard/step/:step`) × (English at the root + one line per
    // localized prefix). Fewer means an address class is 404ing — a missing locale 404s that
    // market's indexed URLs; more means a rule nobody has reasoned about, or a stale locale
    // (the `hi` shape of GH#87) redirecting a prefix the router no longer serves.
    const expected = ['', ...LOCALIZED.map(lang => `/${lang}`)].flatMap(prefix => [
      `${prefix}/wizard`,
      `${prefix}/wizard/step/:step`,
    ]);

    expect(wizardRedirects.map(rule => rule.source).sort()).toEqual(expected.sort());
  });

  it('makes every one permanent, so the signal consolidates instead of being re-crawled', () => {
    // A rule without a status is a 302 on Cloudflare, and Google would keep the old URL in
    // the index. 308 is what Vercel's `permanent: true` emitted; equivalent to 301 for Google.
    expect(new Set(wizardRedirects.map(rule => rule.status))).toEqual(new Set([308]));
  });

  it('sends every rule to a bare /upload in its own locale, with no query string', () => {
    // The load-bearing decision of this PR. A reader arriving from a Google result must land
    // on the upload page, NOT on a page that immediately throws a full-screen dialog over
    // itself — that is the intrusive-interstitial pattern, on an 85%-mobile audience. Nothing
    // stops a future edit from writing `?step=:step` by hand, which is what this asserts
    // against.
    for (const rule of wizardRedirects) {
      expect(rule.destination, `${rule.source} must not carry a query string`).not.toContain('?');
      // The locale must be carried through: an Indonesian reader redirected to the English
      // `/upload` is dropped out of their own funnel silently.
      const lang = localeOf(rule.source);
      expect(rule.destination).toBe(lang ? `/${lang}/upload` : '/upload');
    }
  });

  it('lists static rules before dynamic ones, as Cloudflare requires', () => {
    const isDynamic = (source: string) => /[:*]/.test(source);
    const firstDynamic = redirects.findIndex(rule => isDynamic(rule.source));
    const staticAfter = redirects.slice(firstDynamic).filter(rule => !isDynamic(rule.source));

    expect(staticAfter).toEqual([]);
  });
});

describe('_redirects localized legal pages', () => {
  it('every non-English /:lang/privacy and /:lang/terms redirects 308 to the English page', () => {
    // Plan 2026-11-09 task 08a (R5): the legal text is English-only, so a locale URL under its
    // own hreflang claimed a translation that does not exist. Both slash shapes, every locale,
    // derived from SUPPORTED_LANGUAGES: an eleventh locale without its four lines fails here.
    const legal = redirects.filter(rule => /^\/[a-z]{2}\/(privacy|terms)\/?$/.test(rule.source));
    const expected = LOCALIZED.flatMap(lang =>
      ['privacy', 'terms'].flatMap(page => [
        `/${lang}/${page} /${page} 308`,
        `/${lang}/${page}/ /${page} 308`,
      ])
    );
    expect(legal.map(r => `${r.source} ${r.destination} ${r.status}`).sort()).toEqual(
      expected.sort()
    );
  });

  it('redirects no English legal page anywhere', () => {
    expect(redirects.filter(r => /^\/(privacy|terms)\/?$/.test(r.source))).toEqual([]);
  });
});

describe('_headers wizard asset cache header', () => {
  it('caches the step assets by their hyphenated prefix, never the removed routes', () => {
    const rule = headers.find(entry => entry.source.startsWith('/wizard/'));

    expect(rule?.source).toBe('/wizard/step-*');
  });
});

/**
 * Cloudflare's first-match semantics for the subset of the grammar these rules use: `:name`
 * matches one path segment, a trailing `*` matches the rest. Enough to answer "which rule does
 * this request hit" without a deploy; the live check is `curl` against production.
 */
function firstMatch(path: string) {
  for (const rule of redirects) {
    const names: string[] = [];
    const pattern = rule.source
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:(\w+)/g, (_, name: string) => (names.push(name), '([^/]+)'))
      .replace(/\*$/, () => (names.push('splat'), '(.*)'));
    const match = new RegExp(`^${pattern}$`).exec(path);
    if (!match) continue;
    const destination = names.reduce(
      (out, name, i) => out.replace(`:${name}`, match[i + 1]),
      rule.destination
    );
    return { status: rule.status, destination };
  }
  return null;
}

describe('_redirects trailing-slash forms (#380)', () => {
  // html_handling (`drop-trailing-slash`) answers these with a 307, a temporary redirect; a crawler
  // may keep the slashed address as its own URL. Measured: /id/ sat in Search Console beside /id.
  it.each([
    ['/upload/', '/upload'],
    ['/id/', '/id'],
    ['/id/upload/', '/id/upload'],
    ['/who-doesnt-follow-me-back/', '/who-doesnt-follow-me-back'],
    ['/docs/compare/vs-unfollowgram/', '/docs/compare/vs-unfollowgram'],
  ])('%s answers 308 to %s', (from, to) => {
    expect(firstMatch(from)).toEqual({ status: 308, destination: to });
  });

  it('leaves a specific rule above it answering in one hop', () => {
    expect(firstMatch('/ar/privacy/')).toEqual({ status: 308, destination: '/privacy' });
  });

  it('never matches the root, and never matches its own destination', () => {
    expect(firstMatch('/')).toBeNull();
    for (const from of ['/upload/', '/id/upload/', '/docs/compare/vs-unfollowgram/']) {
      expect(firstMatch(firstMatch(from)!.destination)).toBeNull();
    }
  });

  it('the gate goes red on a slashed path it does not cover', () => {
    // Control: four segments is past the deepest rule, so this must find nothing. If it ever
    // matches, the depth claim in _redirects' comment has changed and so must this file.
    expect(firstMatch('/a/b/c/d/')).toBeNull();
  });
});

describe('_redirects privacy address in the AdSense console', () => {
  it("sends /policy, which Google's messages link to, to the policy itself", () => {
    expect(redirects.filter(rule => rule.source === '/policy')).toEqual([
      expect.objectContaining({ destination: '/privacy', status: 308 }),
    ]);
  });
});
