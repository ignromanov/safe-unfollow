/**
 * The docs pages as they are on disk: `docs/compare/index.md` is served at `/docs/compare`.
 *
 * Read from the files and not from the registry (src/content/articles.ts), so that
 * src/__tests__/config/articles.test.ts can compare the two: a page left out of the registry is
 * never built, and nothing else would report it.
 */
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return markdownFiles(full);
    return entry.endsWith(".md") ? [full] : [];
  });
}

/** A page's served path, without a trailing slash, and its source file. */
export function docsPages(docsDir: string): Array<{ path: string; file: string }> {
  const pages = markdownFiles(docsDir).map(file => ({
    path: `/docs/${relative(docsDir, file).replace(/\.md$/, "")}`.replace(/\/index$/, ""),
    file,
  }));
  if (pages.length === 0) throw new Error(`docs-paths: found no docs pages under ${docsDir}`);
  return pages;
}

export function docsPaths(docsDir: string): string[] {
  return docsPages(docsDir).map(page => page.path);
}

/** `last_updated: 2026-09-08` in a page's front matter. */
const LAST_UPDATED = /^---\r?\n(?:(?!---).*\r?\n)*?last_updated:\s*["']?(\d{4}-\d{2}-\d{2})["']?\r?\n/;

/**
 * Each docs path mapped to its front-matter `last_updated`: the sitemap's `<lastmod>` for that
 * page. Throws on a page without one rather than falling back to today, which would tell a crawler
 * that the page changes on every deploy.
 */
export function docsLastUpdated(docsDir: string): Map<string, string> {
  return new Map(
    docsPages(docsDir).map(({ path, file }) => {
      const date = LAST_UPDATED.exec(readFileSync(file, "utf-8"))?.[1];
      if (!date) {
        throw new Error(
          `docs-paths: ${relative(docsDir, file)} declares no last_updated (YYYY-MM-DD). ` +
            "The sitemap dates each docs page from it; give the page the date its content changed."
        );
      }
      return [path, date] as const;
    })
  );
}
