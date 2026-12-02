import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readRedirectRules } from '../../scripts/static-config';

/**
 * iOS asks for `/apple-touch-icon-precomposed.png` and size variants such as
 * `/apple-touch-icon-120x120.png` on its own, ignoring the `<link>` in the page; each was a 404
 * (Cloudflare, 2026-11-24 to 12-01). One `_redirects` rule sends every variant to the one icon.
 *
 * The matcher below is Cloudflare's first-match rule for the grammar this file uses (`:name` is
 * one segment, `*` is the rest). The runtime check was `wrangler dev`; this guards the file.
 */
const ROOT = resolve(__dirname, '../..');
const redirects = readRedirectRules(ROOT);

function firstMatch(path: string) {
  for (const rule of redirects) {
    const pattern = rule.source
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:\w+/g, '[^/]+')
      .replace(/\*$/, '.*');
    if (new RegExp(`^${pattern}$`).test(path)) return rule;
  }
  return null;
}

describe('apple-touch-icon variants', () => {
  it('the icon they are sent to ships', () => {
    expect(existsSync(resolve(ROOT, 'public/apple-touch-icon.png'))).toBe(true);
  });

  it.each([
    '/apple-touch-icon-precomposed.png',
    '/apple-touch-icon-120x120.png',
    '/apple-touch-icon-120x120-precomposed.png',
    '/apple-touch-icon-240x240.png',
    '/apple-touch-icon-180x180-precomposed.png',
  ])('%s answers 308 with the 180x180 icon', path => {
    expect(firstMatch(path)).toMatchObject({ destination: '/apple-touch-icon.png', status: 308 });
  });

  it('leaves the real icon alone, so the rule cannot loop', () => {
    expect(firstMatch('/apple-touch-icon.png')).toBeNull();
  });
});
