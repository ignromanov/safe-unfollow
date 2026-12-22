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

const LAYOUT = readFileSync(join(DOCS_ROOT, '_layouts', 'default.html'), 'utf-8');

/** The one `<style>` block the site has. Every rule below has to live in it. */
const CSS = /<style>([\s\S]*?)<\/style>/.exec(LAYOUT)?.[1] ?? '';

/**
 * Smallest viewport worth designing for — an iPhone SE in portrait. 85% of this
 * property's traffic is mobile, so this is the common case, not the edge one.
 */
const NARROW_VIEWPORT = 375;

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
 * Every image the docs reference, with the markdown that declares it. Kramdown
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
    // `body { max-width: 800px }` bounds the container, not the replaced element
    // inside it. Without this rule a 2950px screenshot lays out at 2950px and
    // takes the whole document with it — the page scrolls sideways and the prose
    // leaves the screen.
    const rule = /(^|[\s,{}])img\b[^{]*\{([^}]*)\}/m.exec(CSS);
    expect(rule, 'the stylesheet declares no img rule').not.toBeNull();
    expect(rule![2]).toMatch(/max-width:\s*100%/);
    // Clamping width alone would squash the image; height:auto keeps the ratio.
    expect(rule![2]).toMatch(/height:\s*auto/);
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

  it('narrows its horizontal chrome on a phone', () => {
    // body padding 20px + .container padding 40px, on both sides, is 120px of
    // the 375px an iPhone SE has — a third of the screen spent on margin.
    const query = new RegExp(`@media[^{]*max-width:\\s*(\\d+)px`, 'g');
    const breakpoints = [...CSS.matchAll(query)].map(m => Number(m[1]));
    expect(breakpoints, 'the stylesheet has no @media query').not.toHaveLength(0);
    expect(Math.max(...breakpoints)).toBeGreaterThanOrEqual(NARROW_VIEWPORT);
  });

  it('breaks a token too long for the column instead of widening the page', () => {
    // `pre` has scrolled since before this file existed; inline `code` never
    // has, and the longest path in this corpus is 54 characters. Measured at
    // 375px: 511px of `code` in a 315px column, 166px of document overflow.
    const rule = /(^|[\s,{}])body\s*\{([^}]*)\}/m.exec(CSS);
    expect(rule, 'the stylesheet declares no body rule').not.toBeNull();
    expect(rule![2]).toMatch(/overflow-wrap:\s*(break-word|anywhere)/);
  });

  it('lets a wide table scroll inside itself rather than widening the page', () => {
    // Eight of these pages carry tables of up to five columns with prose cells.
    // A table has no width it can be told to respect, so the choice is between
    // the table scrolling and the document scrolling.
    const rule = /(^|[\s,{}])table\b[^{]*\{([^}]*)\}/m.exec(CSS);
    expect(rule, 'the stylesheet declares no table rule').not.toBeNull();
    expect(rule![2]).toMatch(/overflow-x:\s*auto/);
  });
});

/**
 * The backdrop prose is actually rendered on, read from the stylesheet rather
 * than assumed. It was hardcoded `#ffffff` and happened to be right, because
 * `.container` declares the keyword `white` — a coincidence of agreement, not a
 * check. Change that declaration and a hardcoded constant keeps reporting green.
 * Found by a sibling session reviewing this gate.
 */
const NAMED_COLOURS: Record<string, string> = { white: '#ffffff', black: '#000000' };

function declaredBackground(selector: string): string {
  const rule = new RegExp(`\\.${selector}\\s*\\{([^}]*)\\}`, 'm').exec(CSS)?.[1] ?? '';
  const raw = /background(?:-color)?:\s*(#[0-9a-f]{6}|\w+)/i.exec(rule)?.[1] ?? '';
  return NAMED_COLOURS[raw.toLowerCase()] ?? raw;
}

const PROSE_BACKDROP = declaredBackground('container');

/** WCAG 2.1 AA for text below 18.66px bold / 24px regular — which is all of it here. */
const AA_TEXT = 4.5;

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('docs layout — the palette keeps the promise the pages make', () => {
  /**
   * `accessibility.md` tells readers, in its body and in its meta description,
   * that the product follows WCAG 2.1 AA. The stylesheet it is rendered by is
   * the thing that either honours that or does not, and until this gate existed
   * the two could disagree indefinitely: the page said AA while every link on
   * all fourteen pages measured 3.15:1 against a 4.5:1 requirement.
   *
   * The conditional is the point. If the claim is ever withdrawn this gate
   * withdraws with it, rather than enforcing a standard nobody promised.
   */
  const ACCESSIBILITY = readFileSync(join(DOCS_ROOT, 'accessibility.md'), 'utf-8');
  const CLAIMS_AA = /WCAG\s*2\.1\s*AA/i.test(ACCESSIBILITY);

  it.runIf(CLAIMS_AA)('renders body links at AA against the container', () => {
    const rule = /(^|[\s,{}])a\s*\{([^}]*)\}/m.exec(CSS);
    const color = /color:\s*(#[0-9a-f]{6})/i.exec(rule?.[2] ?? '')?.[1];
    expect(color, 'no link colour found').toBeDefined();
    expect(contrast(color!, PROSE_BACKDROP)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.runIf(CLAIMS_AA)('renders nav buttons at AA in both rest and hover', () => {
    const rest = /\.back-link\s*\{([^}]*)\}/m.exec(CSS)?.[1] ?? '';
    const hover = /\.back-link:hover\s*\{([^}]*)\}/m.exec(CSS)?.[1] ?? '';
    const label = /(?:^|;)\s*color:\s*(\w+|#[0-9a-f]{6})/i.exec(rest)?.[1];
    const restFill = /background:\s*(#[0-9a-f]{6})/i.exec(rest)?.[1];
    const hoverFill = /background:\s*(#[0-9a-f]{6})/i.exec(hover)?.[1];
    expect({ label, restFill, hoverFill }).toEqual({
      label: expect.anything(),
      restFill: expect.anything(),
      hoverFill: expect.anything(),
    });
    // The label is `white` by keyword, not by hex; resolve the one keyword used.
    const labelHex = label === 'white' ? '#ffffff' : label!;
    // Hover is a state the reader can sit in, so it carries the same duty.
    expect(contrast(labelHex, restFill!)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(labelHex, hoverFill!)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('resolved a real backdrop rather than assuming one', () => {
    // Guards the two assertions above: an unparsed background would fall back to
    // the empty string and every contrast computation would throw or pass oddly.
    expect(PROSE_BACKDROP).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(DOCS)('$name puts no link on the code backdrop', doc => {
    // `code` and `pre` declare their own background, and the link colour measures
    // 4.41:1 against it — under the 4.5 this page promises. No page does this
    // today, so the palette is sound as rendered; this keeps it that way rather
    // than darkening a colour a sibling session has already verified on preview.
    // If a link like [see `foo.ts`](/x) is ever wanted, the fix is the palette.
    const linksWithCode = [...doc.text.matchAll(/\[[^\]]*`[^`]+`[^\]]*\]\(/g)].map(m => m[0]);
    expect(linksWithCode).toEqual([]);
  });

  it('states the claim this gate is conditioned on', () => {
    // Guards the two `runIf`s above: if the phrasing in accessibility.md drifts,
    // both would skip silently and the palette would go unchecked.
    expect(CLAIMS_AA).toBe(true);
  });
});

describe('docs FAQ — the structured data says what the page says', () => {
  /**
   * Google shows FAQ rich results only where the schema's questions and answers
   * are visible on the page. That parity is not something a JSON file can hold
   * on its own: `faq.md` is edited by people and `faq-page-schema.html` is not
   * regenerated when they do. So this gate re-derives both sides from the page
   * and compares, rather than reading the schema and believing it.
   */
  const FAQ = readFileSync(join(DOCS_ROOT, 'faq.md'), 'utf-8');
  const SCHEMA = readFileSync(join(DOCS_ROOT, '_includes', 'faq-page-schema.html'), 'utf-8');
  const JSON_LD = JSON.parse(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(SCHEMA)![1],
  );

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
    expect(FAQ).toContain('{% include faq-page-schema.html %}');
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
    expect(readFileSync(join(DOCS_ROOT, 'is-it-safe.md'), 'utf-8')).toContain(
      '{% include faq-schema.html %}',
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
