import { INTENT_PATHS } from './intent-pages';
import { LEGAL_PATHS } from './legal-pages';

/**
 * Pages that exist in English only: the legal pages (308s from every locale) and the intent
 * pages (404 under a locale). Their URL carries no language choice, so neither the early
 * redirect in index.html nor the hooks that persist the URL's language may act on them.
 * index.html cannot import this list; index-html.test.ts holds its inline copy to it.
 */
export const ENGLISH_ONLY_PATHS: readonly string[] = [...LEGAL_PATHS, ...INTENT_PATHS];

/** True for an English-only page, with or without a trailing slash. */
export function isEnglishOnlyPath(pathname: string): boolean {
  return ENGLISH_ONLY_PATHS.includes(pathname.replace(/\/$/, ''));
}
