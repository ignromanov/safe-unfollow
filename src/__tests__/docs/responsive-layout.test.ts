import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const DOCS_ROOT = join(process.cwd(), 'docs');

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return entry === 'assets' ? [] : markdownFiles(full);
    return full.endsWith('.md') ? [full] : [];
  });
}

const DOCS = markdownFiles(DOCS_ROOT).map(path => ({
  name: relative(DOCS_ROOT, path),
  text: readFileSync(path, 'utf-8'),
}));

/** The article rules in `src/styles.css`: `.docs-prose { … }`, up to the end of its layer. */
const STYLES = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf-8');
const PROSE = STYLES.slice(STYLES.indexOf('.docs-prose {'));
const CSS = PROSE.slice(0, PROSE.indexOf('\n}\n'));

/** The declarations of one rule nested in `.docs-prose`, e.g. `pre`. */
function rule(selector: string): string {
  return CSS.split(`\n    ${selector} {\n`)[1]?.split('}')[0] ?? '';
}

/**
 * Reads a PNG's intrinsic size from its IHDR chunk, which is fixed at bytes
 * 16..24 of every PNG. Read rather than tabulated: a dimension written down by
 * hand is the class of fact this repo has watched drift four times.
 */
function pngSize(path: string): { width: number; height: number } {
  const head = readFileSync(path).subarray(0, 24);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/**
 * Every image the docs reference, with the markdown that declares it. Markdown
 * turns `![alt](src)` into a bare `<img src alt>` — no width, no height, no
 * loading — so anything else the browser needs has to be an inline attribute
 * list (`{: width="…"}`) written beside the image.
 */
const IMAGES = DOCS.flatMap(doc =>
  [...doc.text.matchAll(/!\[[^\]]*\]\((\/docs\/([^)]+))\)(\{:[^}]*\})?/g)].map(m => ({
    page: doc.name,
    url: m[1],
    file: join(process.cwd(), 'public', 'docs', m[2]),
    ial: m[3] ?? '',
  })),
);

describe('docs layout — the page fits the viewport it is read on', () => {
  it('has images to check at all', () => {
    // Guards the three assertions below: an empty match set passes them all
    // vacuously, and the regex above is the kind that silently stops matching.
    expect(IMAGES.length).toBeGreaterThan(0);
  });

  it('constrains images to their container', () => {
    // Tailwind's reset gives every image `max-width: 100%; height: auto`. Without it a 2950px
    // screenshot lays out at 2950px and the page scrolls sideways.
    expect(STYLES).toMatch(/^@import ['"]tailwindcss['"]/m);
    expect(rule('img')).not.toMatch(/width|height/);
  });

  it.each(IMAGES)('$page declares the real size of $url', image => {
    // With `height: auto` and no declared size the browser reserves no box until
    // the bytes arrive, then reflows the article under the reader's thumb. The
    // width/height pair is what lets it reserve the right aspect ratio up front.
    const width = /width="(\d+)"/.exec(image.ial)?.[1];
    const height = /height="(\d+)"/.exec(image.ial)?.[1];
    expect(width, `${image.url} declares no width`).toBeDefined();
    expect(height, `${image.url} declares no height`).toBeDefined();

    // Read from the file, never from the markdown: a declared ratio that drifts
    // from the real one distorts the image instead of merely failing to reserve.
    const actual = pngSize(image.file);
    expect({ width: Number(width), height: Number(height) }).toEqual(actual);
  });

  it.each(IMAGES)('$page defers $url off the critical path', image => {
    // Both screenshots sit below the fold on every viewport. Fetching them
    // eagerly spends the mobile connection before the prose above them renders.
    expect(image.ial).toMatch(/loading="lazy"/);
  });

  it('breaks a token too long for the column instead of widening the page', () => {
    // The longest path in this corpus is 54 characters: 166px of sideways scroll at 375px.
    expect(CSS.slice(0, CSS.indexOf('> *'))).toMatch(/overflow-wrap:\s*(break-word|anywhere)/);
  });

  it.each(['pre', '.table-scroll'])('lets %s scroll inside itself, not the page', selector => {
    expect(rule(selector)).toMatch(/overflow-x:\s*auto/);
  });

  it('promises WCAG 2.1 AA, which a11y/docs-prose-contrast.test.ts measures', () => {
    // If the page withdraws the claim, that file enforces a standard nobody promised.
    expect(readFileSync(join(DOCS_ROOT, 'accessibility.md'), 'utf-8')).toMatch(/WCAG\s*2\.1\s*AA/i);
  });
});

describe('docs FAQ — the structured data says what the page says', () => {
  /**
   * Google shows FAQ rich results only where the schema's questions and answers
   * are visible on the page. That parity is not something a JSON file can hold
   * on its own: `faq.md` is edited by people and `faq-schema/faq.json` is not
   * regenerated when they do. So this gate re-derives both sides from the page
   * and compares, rather than reading the schema and believing it.
   */
  const FAQ = readFileSync(join(DOCS_ROOT, 'faq.md'), 'utf-8');
  const JSON_LD = JSON.parse(readFileSync(join(DOCS_ROOT, 'faq-schema', 'faq.json'), 'utf-8'));

  /**
   * Flattens one question's markdown body the way the schema stores it.
   *
   * A list item becomes a sentence: it ends in a full stop unless it already ends in
   * punctuation. Joined with bare spaces, "Chose JSON format … Chose only the …
   * section Downloaded …" ran three items into one unpunctuated string, and an engine
   * that cuts an answer into sentences cut it in the wrong places.
   */
  function plain(markdown: string): string {
    return markdown
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim()
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        if (!line.startsWith('- ')) return line;
        const item = line.slice(2).trim();
        return /[.!?:;]$/.test(item) ? item : `${item}.`;
      })
      .join(' ');
  }

  /**
   * The raw markdown body under one `### ` heading, or null if the heading is gone.
   *
   * `$` under the `m` flag is end-of-LINE, so a lazy body capture stops at the first
   * newline and every multi-line answer silently truncates. `$(?![\s\S])` is
   * end-of-input. Found by this gate disagreeing with the generated file; extracted
   * here so the two callers cannot drift into two different readings of the page.
   */
  function bodyUnder(page: string, heading: string): string | null {
    const match = new RegExp(
      `^### ${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n([\\s\\S]*?)(?=\\n#{2,3} |$(?![\\s\\S]))`,
      'm',
    ).exec(page);
    return match ? match[1] : null;
  }

  const entries: Array<{ name: string; acceptedAnswer: { text: string } }> = JSON_LD.mainEntity;

  it('is a FAQPage the page actually carries', () => {
    expect(JSON_LD['@type']).toBe('FAQPage');
    expect(entries.length).toBeGreaterThan(0);
    expect(FAQ).toMatch(/^faq_schema: faq-schema\/faq\.json$/m);
  });

  it.each(entries.map(e => e.name))('asks %s as a visible heading', name => {
    expect(FAQ).toContain(`### ${name}\n`);
  });

  it.each(entries)('answers $name with the page’s own words', entry => {
    const body = bodyUnder(FAQ, entry.name);
    expect(body, `no body found under ${entry.name}`).not.toBeNull();
    expect(entry.acceptedAnswer.text).toBe(plain(body!));
  });

  /**
   * The other direction. The two cases above check every schema entry against the page, and
   * would stay green over a schema of one entry. Operator ruling 2026-11-09 (plan
   * 2026-11-09-seo-aeo-geo, Global Constraints): every visible question carries its schema twin,
   * verbatim, because the markup is read by AI agents and Google's FAQ rich results ended
   * 2026-05-07. The one exception is named and asserted below.
   */
  it('every faq.md question except the is-it-safe one has a FAQPage entry with its body as text', () => {
    const headings = [...FAQ.matchAll(/^### (.+)$/gm)].map(m => m[1].trim());
    const expected = headings.filter(h => h !== 'Is it safe? Where do my data go?');
    // Control: the exception is really on the page, so the filter removed exactly one heading.
    expect(headings.length - expected.length).toBe(1);
    expect(entries.map(e => e.name)).toEqual(expected);
    for (const name of expected) {
      expect(entries.find(e => e.name === name)?.acceptedAnswer.text, name).toBe(
        plain(bodyUnder(FAQ, name)!),
      );
    }
  });

  it('leaves the "is it safe" query to the page built for it', () => {
    // /docs/is-it-safe is a whole page on that intent and carries its own
    // FAQPage. Two of our URLs competing for one query splits the authority
    // between them; this asserts the omission is deliberate and stays that way.
    expect(entries.map(e => e.name).join(' ')).not.toMatch(/is it safe/i);
    expect(readFileSync(join(DOCS_ROOT, 'is-it-safe.md'), 'utf-8')).toMatch(
      /^faq_schema: faq-schema\/is-it-safe\.json$/m,
    );
  });

  /**
   * The omission above governs the schema and says nothing about the visible page —
   * and the visible page is where the duplication actually was. Until 2026-09-09
   * `faq.md` answered this question in a paragraph that restated `is-it-safe.md`'s
   * second checkable fact almost clause for clause, closing sentence included, while
   * being the one page in the docs corpus that did **not** link to it: five internal
   * pages pointed at `/docs/is-it-safe` and the FAQ answered instead.
   *
   * Asserted as routing, not as wording. Lengthening the answer is a copy call and
   * this gate stays out of it; silently removing the pointer is what would put two of
   * our URLs back on one query, and that is what goes red.
   *
   * ⛔ Sizing this correctly matters more than the fix: `/docs/faq` measured 0 clicks
   * on 237 impressions in the 91 days to 2026-09-02, so nothing here recovers lost
   * clicks. `/docs/is-it-safe` shipped 2026-09-03 and is absent from that export
   * because it did not exist yet — absent, not zero. The point is to consolidate the
   * internal signal before that page's own history forms.
   */
  it('routes the "is it safe" answer to the page built for that query', () => {
    const answer = bodyUnder(FAQ, 'Is it safe? Where do my data go?');
    expect(answer, 'the "is it safe" question left faq.md').not.toBeNull();
    expect(answer, 'faq.md answers "is it safe" without routing to /docs/is-it-safe').toContain(
      '](/docs/is-it-safe)',
    );

    // Control. `.toContain` on a body this gate also proves non-null would pass just
    // as happily if every answer on the page carried the link, or if `bodyUnder` were
    // returning the whole file — neither of which this test would notice. A sibling
    // answer that must NOT carry it separates "the pointer is where we put it" from
    // "the matcher finds it anywhere".
    const sibling = bodyUnder(FAQ, 'Does it work on mobile?');
    expect(sibling, 'control heading left faq.md — the control no longer controls').not.toBeNull();
    expect(sibling).not.toContain('](/docs/is-it-safe)');
  });
});

describe('docs — a number a reader can check, or no number', () => {
  /**
   * The published spec said "1,601 tests" and "98% coverage" in four places. The
   * suite passed 3 442 the day this was written and the configured gates are 85
   * and 80 — so the count was 1 841 low and the coverage 13 points high, on the
   * page most likely to be quoted back at us.
   *
   * A test count cannot be stated durably: it changes on the commit that adds a
   * test and nothing recomputes prose. A threshold can, because one file decides
   * it — so that is the only shape allowed here, and this reads the decider.
   */
  const VITEST_CONFIG = readFileSync(join(process.cwd(), 'vitest.config.ts'), 'utf-8');

  const THRESHOLDS = new Set(
    [...VITEST_CONFIG.matchAll(/^\s*(?:statements|branches|functions|lines):\s*(\d+),/gm)].map(
      m => m[1],
    ),
  );

  it('reads the thresholds it is going to enforce', () => {
    // Without this the two assertions below pass against an empty set, which is
    // the failure mode that put a hand-typed 98% in front of readers to begin with.
    expect(THRESHOLDS.size).toBeGreaterThan(0);
  });

  it.each(DOCS)('$name states no test count', doc => {
    const counts = [...doc.text.matchAll(/\b[\d,]{3,}\s+tests\b/gi)].map(m => m[0]);
    expect(counts).toEqual([]);
  });

  it.each(DOCS)('$name quotes no coverage figure the config does not set', doc => {
    const claimed = [...doc.text.matchAll(/(\d{1,3})%\s*(?=coverage)|coverage[^.\n]{0,20}?(\d{1,3})%/gi)]
      .map(m => m[1] ?? m[2])
      .filter((v): v is string => Boolean(v));
    const unbacked = claimed.filter(v => !THRESHOLDS.has(v));
    expect(unbacked, `not set in vitest.config.ts: ${unbacked.join(', ')}`).toEqual([]);
  });
});
