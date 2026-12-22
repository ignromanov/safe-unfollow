import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { docsLastUpdated, docsPaths } from '../../../scripts/docs-paths';

const REAL_DOCS = resolve(__dirname, '../../../docs');

const fixtureRoot = mkdtempSync(join(tmpdir(), 'docs-paths-'));
afterAll(() => rmSync(fixtureRoot, { recursive: true, force: true }));

let fixtureCount = 0;

/** A throwaway docs tree. `files` maps a path under it to that file's contents. */
function fixture(files: Record<string, string>): string {
  const root = join(fixtureRoot, `case-${++fixtureCount}`);
  mkdirSync(root, { recursive: true });
  for (const [name, contents] of Object.entries(files)) {
    const full = join(root, name);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, contents, 'utf-8');
  }
  return root;
}

const page = (date = '2026-09-08') => `---\ntitle: "x"\nlast_updated: ${date}\n---\n\nbody\n`;

describe('docsPaths', () => {
  it('gives each file its served address, index files at their section', () => {
    const root = fixture({ 'index.md': page(), 'faq.md': page(), 'compare/index.md': page() });
    expect(docsPaths(root).sort()).toEqual(['/docs', '/docs/compare', '/docs/faq']);
  });

  it('ignores files that are not pages', () => {
    const root = fixture({ 'index.md': page(), 'faq-schema/faq.json': '{}' });
    expect(docsPaths(root)).toEqual(['/docs']);
  });

  it('refuses to return an empty list', () => {
    expect(() => docsPaths(fixture({}))).toThrow(/no docs pages/i);
  });
});

describe('the lastmod each docs page gives the sitemap', () => {
  it('comes from last_updated in the front matter', () => {
    const root = fixture({ 'index.md': page('2026-09-08'), 'faq.md': page('2026-11-09') });
    expect(Object.fromEntries(docsLastUpdated(root))).toEqual({
      '/docs': '2026-09-08',
      '/docs/faq': '2026-11-09',
    });
  });

  it('refuses a page without one rather than dating it today', () => {
    const undated = fixture({ 'faq.md': '---\ntitle: "x"\n---\n\nlast_updated: 2026-01-01\n' });
    expect(() => docsLastUpdated(undated)).toThrow(/last_updated/);
  });

  it('dates every real docs page', () => {
    expect([...docsLastUpdated(REAL_DOCS).keys()].sort()).toEqual(docsPaths(REAL_DOCS).sort());
  });
});
