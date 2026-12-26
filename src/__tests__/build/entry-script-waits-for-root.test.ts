import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * The app looks for `#root` once, as soon as its entry script runs. An `async` script runs the
 * moment it is ready, and a returning reader has it cached, so it could run before the parser had
 * reached `#root`: the page then stayed a dead skeleton with no error (seen on the live site,
 * 2026-12-26). A module script without `async` waits for the whole document.
 */
const dist = resolve(__dirname, '../../../dist');
const built = existsSync(dist) && existsSync(join(dist, 'index.html'));

const ENTRY = /<script\b[^>]*\bsrc="\/assets\/app-[^>]*>/g;

function pagesWithRoot(): { page: string; html: string }[] {
  return readdirSync(dist, { recursive: true, encoding: 'utf-8' })
    .filter(name => name.endsWith('.html'))
    .map(name => ({
      page: relative(dist, join(dist, name)),
      html: readFileSync(join(dist, name), 'utf-8'),
    }))
    .filter(({ html }) => /\bid="?root\b/.test(html));
}

describeDist('the entry script waits for #root', built, () => {
  const pages = built ? pagesWithRoot() : [];

  it('should find the prerendered pages', () => {
    expect(pages.map(({ page }) => page)).toEqual(
      expect.arrayContaining(['index.html', 'results.html', 'upload.html'])
    );
  });

  it('should load the entry once on every page, as a module and never async', () => {
    const wrong = pages.flatMap(({ page, html }) => {
      const tags = html.match(ENTRY) ?? [];
      const [tag = ''] = tags;
      const good = tags.length === 1 && /type="?module\b/.test(tag) && !/\sasync\b/.test(tag);
      return good ? [] : [`${page}: ${tags.join(' ') || 'no entry script'}`];
    });

    expect(wrong).toEqual([]);
  });
});
