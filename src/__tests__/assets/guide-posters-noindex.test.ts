import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readHeaderRules } from '../../../scripts/static-config';

/**
 * Google picked the step-4 video poster as the search thumbnail for six landing pages, over the
 * image meant for it, after #377 had already taken that poster out of the schema (GSC,
 * 2026-12-08). The posters stay on the page, so the header is what keeps them out of the index.
 *
 * The file names are read from `public/wizard`, so a ninth step or a renamed poster fails here.
 * The matcher covers the grammar these rules use: `*` is any run of characters.
 */
const ROOT = resolve(__dirname, '../../..');
const files = readdirSync(resolve(ROOT, 'public/wizard')).map(name => `/wizard/${name}`);
const posters = files.filter(path => path.endsWith('-poster.jpg'));
const videos = files.filter(path => /\.(mp4|webm)$/.test(path));

const noindexSources = readHeaderRules(ROOT)
  .filter(rule =>
    rule.headers.some(h => h.key.toLowerCase() === 'x-robots-tag' && /\bnoindex\b/i.test(h.value))
  )
  .map(rule => rule.source)
  .filter(source => source.startsWith('/'));

function servedNoindex(path: string): boolean {
  return noindexSources.some(source => {
    const pattern = source.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${pattern}$`).test(path);
  });
}

describe('the guide posters stay out of image search', () => {
  it('finds both kinds of file, so the lists below are not empty', () => {
    expect(posters.length).toBeGreaterThan(0);
    expect(videos.length).toBeGreaterThan(0);
  });

  it('serves every poster with X-Robots-Tag: noindex', () => {
    expect(posters.filter(path => !servedNoindex(path))).toEqual([]);
  });

  it('leaves the videos indexable', () => {
    expect(videos.filter(servedNoindex)).toEqual([]);
  });

  it('leaves robots.txt crawling them, so the header can be read at all', () => {
    const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf-8');
    expect(robots).not.toMatch(/^Disallow:\s*\/wizard/m);
  });
});
