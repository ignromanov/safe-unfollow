import { SUPPORTED_LANGUAGES } from '@/config/languages';
import type { ProPage } from '@/lib/stats/pro-events';

const NAMED_PAGES: readonly ProPage[] = [
  'upload',
  'results',
  'cleanup',
  'sample',
  'privacy',
  'terms',
];

/** The page a header press came from, language prefix dropped (closed vocabulary). */
export function pageOf(pathname: string): ProPage {
  const parts = pathname.split('/').filter(Boolean);
  const lead = parts[0];
  if (lead !== undefined && (SUPPORTED_LANGUAGES as readonly string[]).includes(lead)) {
    parts.shift();
  }
  const first = parts[0];
  if (first === undefined) return 'home';
  return (NAMED_PAGES as readonly string[]).includes(first) ? (first as ProPage) : 'other';
}
