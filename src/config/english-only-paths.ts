import { COMPONENT_ARTICLES, CONTENT_PREFIXES } from '../content/articles';
import { LEGAL_PATHS } from './legal-pages';

function isAtOrBelow(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Pages that exist in English only: the legal pages (308s from every locale), everything under a
 * content prefix, and the intent pages that still live outside one. Their URL carries no language
 * choice, so neither the early redirect in index.html nor the hooks that persist the URL's
 * language may act on them, and they advertise no alternates.
 * index.html cannot import this list; index-html.test.ts holds its inline copy to it.
 */
export const ENGLISH_ONLY_PREFIXES: readonly string[] = [
  ...LEGAL_PATHS,
  ...CONTENT_PREFIXES,
  ...COMPONENT_ARTICLES.map(article => article.path).filter(
    path => !CONTENT_PREFIXES.some(prefix => isAtOrBelow(path, prefix))
  ),
];

/** True at or below an English-only prefix, whatever query string or fragment follows. */
export function isEnglishOnlyPath(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0]!;
  return ENGLISH_ONLY_PREFIXES.some(prefix => isAtOrBelow(path, prefix));
}
