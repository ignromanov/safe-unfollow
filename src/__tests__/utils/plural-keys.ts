/** Key comparison across locales when a string has plural forms (`key_one`, `key_few`, ...). */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

/**
 * The plural base of a key, or `null` for an ordinary key. A suffix counts only where the same
 * file also has the `_other` form, so a key that merely ends in `_one` is compared literally.
 */
export function pluralBase(key: string, keys: ReadonlySet<string>): string | null {
  const base = key.replace(PLURAL_SUFFIX, '');
  return base !== key && keys.has(`${base}_other`) ? base : null;
}

/** Keys with the plural forms of one string folded into a single entry. */
export function foldPlurals(keys: readonly string[]): string[] {
  const all = new Set(keys);
  return [...new Set(keys.map(key => pluralBase(key, all) ?? key))];
}
