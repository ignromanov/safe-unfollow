/**
 * Which build this is, by who may use Pro features in it:
 * - `sold`: checkout is configured, so Pro is bought (the official site, previews, a fork with
 *   its own Dodo account);
 * - `local`: no checkout, opened on this computer. Every feature is open;
 * - `limited`: no checkout, opened at any other address. The free limits stay and the way to the
 *   full version is a link to the official site.
 *
 * `limited` is also where production lands if its checkout URL goes missing, so it must keep the
 * app working and must never open Pro.
 */
export type Edition = 'sold' | 'local' | 'limited';

/** A build-time constant: with a checkout URL set, every branch behind it leaves the bundle. */
export function isKeyless(): boolean {
  return !import.meta.env.VITE_DODO_CHECKOUT_URL;
}

/** This computer only. A home-network address is a server like any other. */
export function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function getEdition(): Edition {
  if (!isKeyless()) return 'sold';
  return typeof window !== 'undefined' && isLocalHostname(window.location.hostname)
    ? 'local'
    : 'limited';
}
