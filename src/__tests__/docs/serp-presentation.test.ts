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

/**
 * What Google renders of a title. The pixel budget is about 580px, which is
 * roughly sixty characters in the fonts it uses — an approximation, and the
 * reason this is a ceiling rather than a target. Every page here was between 79
 * and 101 characters when this gate was written.
 */
const TITLE_BUDGET = 60;

/** The site name, which a heading must not end with. */
const BRAND = 'SafeUnfollow.app';

/** What Google renders of a meta description before it truncates — about 160 characters. */
const DESCRIPTION_BUDGET = 160;

function frontMatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!block) return {};
  return Object.fromEntries(
    block[1]
      .split('\n')
      .map(line => /^([a-z_]+):\s*(.*)$/.exec(line))
      .filter((m): m is RegExpExecArray => m !== null)
      .map(m => [m[1], unquote(m[2].trim())]),
  );
}

/** A double- or single-quoted YAML scalar, with the quotes taken off. */
function unquote(value: string): string {
  const quoted = /^"(.*)"$|^'(.*)'$/.exec(value);
  return quoted ? (quoted[1] ?? quoted[2]).replace(/''/g, "'") : value;
}

/**
 * Whether YAML would read this value as the string it looks like.
 *
 * The reason this exists is a bug this file's first version shipped to a preview
 * and did not catch. Seven titles were rewritten to use a colon — `title:
 * Instagram Unfollow Tracker FAQ: No Login, Free, Private` — and an unquoted YAML
 * scalar containing ": " is not a string, so the build parsed no front matter and
 * every one of those pages rendered the site-wide fallback title instead.
 *
 * The gate passed anyway, because a regex reads `title:` in places YAML does not.
 * That is the same defect class the corpus decision of 2026-09-03 names: a check
 * that keys on the shape of the text rather than on the fact it stands for.
 *
 * ⚠️ It was already live. `compare/vs-followers-app.md` merged in #183 with a
 * description opening on a double quote, and production served the fallback title
 * and fallback description for that page until this branch.
 *
 * Requiring the quotes, rather than reimplementing YAML's plain-scalar rules,
 * makes the whole class impossible without adding a parser dependency.
 */
function isQuoted(raw: string): boolean {
  return /^".*"$/.test(raw) || /^'.*'$/.test(raw);
}

function rawField(text: string, field: string): string {
  const m = new RegExp(`^${field}:\\s*(.*)$`, 'm').exec(text);
  return m ? m[1].trim() : '';
}

describe('every published page fits the search result it appears in', () => {
  it('finds the docs corpus', () => {
    expect(DOCS.length).toBeGreaterThan(10);
  });

  for (const doc of DOCS) {
    const meta = frontMatter(doc.text);

    it(`${doc.name} renders a title search results can show whole`, () => {
      expect(meta.title, `${doc.name} declares no title`).toBeTruthy();
      expect(
        meta.title.length,
        `${doc.name} renders <title> as ${meta.title.length} chars: "${meta.title}"`,
      ).toBeLessThanOrEqual(TITLE_BUDGET);
    });

    it(`${doc.name} spends its H1 on the topic, not on the brand`, () => {
      // The <h1> is the strongest topical signal a page has. The brand is already in the
      // <title>, the og:title, the canonical host and the nav; repeating it in the heading
      // buys nothing and costs the tail of the one element Google weighs most heavily on
      // topic. Seven of fourteen pages carried it and six did not, so this was drift.
      //
      // Asserted as a trailing suffix, not as containment: `compare/index.md` opens
      // "Instagram Unfollow Tracker — Alternatives Compared", where the brand is the subject
      // of the sentence. An em dash, en dash, hyphen or bar right before the name reads as the
      // same "brand tacked on the end", so any of them counts.
      const h1 = /^#\s+(.*)$/m.exec(doc.text)?.[1]?.trim() ?? '';
      expect(h1, `${doc.name} has no H1`).not.toBe('');
      const endsWithBrandAfterDash =
        h1.endsWith(BRAND) && /[-–—|]\s*$/.test(h1.slice(0, h1.length - BRAND.length));
      expect(
        endsWithBrandAfterDash,
        `${doc.name}'s H1 ends with the brand: "${h1}"`,
      ).toBe(false);
    });

    it(`${doc.name} writes a description the snippet can show whole`, () => {
      // Same defect one field over, and it was on five pages when this was added —
      // one at 240 characters. Measured on the source string, not the rendered
      // attribute: `escape` turns an apostrophe into `&#39;` and inflates the
      // count by four, while the reader sees one character.
      expect(meta.description, `${doc.name} declares no description`).toBeTruthy();
      expect(
        meta.description.length,
        `${doc.name} writes a ${meta.description.length}-character description`,
      ).toBeLessThanOrEqual(DESCRIPTION_BUDGET);
    });

    it(`${doc.name} quotes the two front-matter fields that carry prose`, () => {
      // `instagram-export.md`'s description was once an unquoted scalar reading `... Avoid the #1
      // upload mistake.` YAML starts a comment at a `#` after a space, so production served it cut
      // at "Avoid the".
      for (const field of ['title', 'description']) {
        const raw = rawField(doc.text, field);
        expect(raw, `${doc.name} declares no ${field}`).not.toBe('');
        expect(
          isQuoted(raw),
          `${doc.name}'s ${field} is unquoted: ${raw}. A colon, or a leading quote, makes YAML read it as something other than a string, and the page loses it.`,
        ).toBe(true);
      }
    });

    it(`${doc.name}'s title and description read the same to this file's regex as to YAML`, async () => {
      // The deeper defect behind both bugs this file documents — the colon titles and the
      // `#1` description — is not "unquoted values exist", it is that `frontMatter()` reads
      // front matter with a regex, and a regex can read a value in a place YAML reads
      // something else entirely. Quoting closes the two known shapes of that gap; this
      // closes the class, by checking the reader against a real parser directly rather than
      // against a proxy rule about quote characters.
      //
      // `yaml` is not a declared dependency (js-yaml is present too, both transitive) — no
      // dependency is added for four lines of comparison, and the import happens inside the
      // test rather than at module scope so a resolution change elsewhere in the tree fails
      // this one check, not the whole suite. If it cannot be imported, fail loudly and name
      // why: a check that quietly no-ops is the exact failure mode this file exists to catch.
      let parseYAML: (source: string) => Record<string, unknown>;
      try {
        ({ parse: parseYAML } = await import('yaml'));
      } catch (err) {
        throw new Error(
          `could not import "yaml" to verify ${doc.name} against a real parser: ${String(err)}. ` +
            'This check cannot silently pass — fix the import, do not delete the assertion.',
          { cause: err },
        );
      }
      const block = /^---\n([\s\S]*?)\n---\n/.exec(doc.text);
      const parsed = block ? parseYAML(block[1]) : {};
      for (const field of ['title', 'description'] as const) {
        const regexRead = meta[field];
        const yamlRead = parsed[field] === undefined ? undefined : String(parsed[field]);
        expect(
          regexRead,
          `${doc.name}'s ${field}: this file's regex reads ${JSON.stringify(regexRead)}, YAML reads ${JSON.stringify(yamlRead)}`,
        ).toBe(yamlRead);
      }
    });

    it(`${doc.name} dates itself`, () => {
      // Seven pages carried this field while no template read it, and four of
      // those seven had drifted eight months out of date — invisibility is what
      // let them drift. Rendered now, so a wrong date is a wrong date on screen.
      expect(meta.last_updated, `${doc.name} carries no last_updated`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(
        meta.last_updated <= new Date().toISOString().slice(0, 10),
        `${doc.name} is dated in the future`,
      ).toBe(true);
    });

    it(`${doc.name} links to other docs pages without a trailing slash`, () => {
      // Measured 2026-09-03 against production: /docs/faq returns 200 and
      // /docs/faq/ returns 308, directory indexes included. Every internal link
      // in this corpus ended in a slash until this gate; the slash-free form is
      // also the one scripts/generate-sitemap.ts emits.
      const redirecting = [...doc.text.matchAll(/\]\((\/docs\/[A-Za-z0-9/_-]*)\/\)/g)].map(m => m[1]);
      expect(redirecting, `${doc.name} links through a 308 redirect`).toEqual([]);
    });
  }
});
