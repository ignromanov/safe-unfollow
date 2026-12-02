import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  SEARCH_IMAGE_HEIGHT,
  SEARCH_IMAGE_PATH,
  SEARCH_IMAGE_WIDTH,
  SOCIAL_CARD_HEIGHT,
  SOCIAL_CARD_PATH,
  SOCIAL_CARD_WIDTH,
} from '../../config/preview-images';

/**
 * Every cache that shows our preview images is keyed by the image URL (Meta says so in as many
 * words; Google asks for stable URLs so it can cache them). So replacing the bytes behind an
 * unchanged name is not an update at all: it is how /upload kept the January card in Google's
 * results after V3 shipped under the same `og-image.png`.
 *
 * This pins the hash of each file against its name. Changing the bytes without changing the name
 * fails here, and so does changing the name without re-pinning. The only way to a green run is
 * the one that works: a new file name, in `src/config/preview-images.ts`, and a new pin below.
 */
const ROOT = resolve(__dirname, '../../..');

const PINS: Record<string, string> = {
  '/og-image-v3.png': '41b5a6fd568c4a6cd62e6443ca4c9077428eb8b4f0bcfab9d6f88752ed8eb364',
  '/og-search-v1.jpg': 'f15f26b52141b5eea6e714130439f1a5d73315ecb43f76cc0b20429995a7cc53',
};

const IMAGES = [
  { path: SOCIAL_CARD_PATH, width: SOCIAL_CARD_WIDTH, height: SOCIAL_CARD_HEIGHT },
  { path: SEARCH_IMAGE_PATH, width: SEARCH_IMAGE_WIDTH, height: SEARCH_IMAGE_HEIGHT },
];

const bytesOf = (path: string) => readFileSync(join(ROOT, 'public', path));

/** PNG: IHDR holds width then height as big-endian u32 at offset 16. JPEG: first SOFn marker. */
function dimensionsOf(path: string, buf: Buffer): { width: number; height: number } {
  if (path.endsWith('.png')) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error(`${path}: not a JPEG marker at ${i}`);
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error(`${path}: no SOF marker`);
}

describe('preview image pins', () => {
  it('pins exactly the images the config names, and no others', () => {
    expect(Object.keys(PINS).sort()).toEqual(IMAGES.map(i => i.path).sort());
  });

  it.each(IMAGES)('$path keeps the bytes it was pinned with', ({ path }) => {
    const sha = createHash('sha256').update(bytesOf(path)).digest('hex');
    expect(
      sha,
      `${path} changed under an unchanged name. Caches key on the URL, so save it under a new ` +
        'name, update src/config/preview-images.ts, then re-pin here.'
    ).toBe(PINS[path]);
  });

  it.each(IMAGES)('$path is the size the config declares', ({ path, width, height }) => {
    expect(dimensionsOf(path, bytesOf(path))).toEqual({ width, height });
  });

  it('carries a version in every file name', () => {
    for (const { path } of IMAGES) expect(path).toMatch(/-v\d+\.(png|jpg)$/);
  });

  it('keeps the search image at 16:9 and at least 1200 px wide', () => {
    expect(SEARCH_IMAGE_WIDTH).toBeGreaterThanOrEqual(1200);
    expect(SEARCH_IMAGE_WIDTH * 9).toBe(SEARCH_IMAGE_HEIGHT * 16);
  });

  it('keeps the social card under the WhatsApp ceiling the community reports (300 KB)', () => {
    expect(bytesOf(SOCIAL_CARD_PATH).length).toBeLessThan(300 * 1024);
  });

  it('names the card the same way in index.html as in the config', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    for (const tag of ['og:image', 'twitter:image']) {
      const re = new RegExp(`(?:property|name)="${tag}"\\s+content="([^"]*)"`);
      expect(re.exec(html)?.[1], tag).toBe(`https://safeunfollow.app${SOCIAL_CARD_PATH}`);
    }
  });
});
