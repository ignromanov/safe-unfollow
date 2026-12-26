import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { usernameAvatar, type AvatarSpec } from '@/lib/username-avatar';

// Taken from the approved mock-up's own generator, not from this module. A red row here means that
// faces readers already know have changed: that is a design decision, not a snapshot to refresh.
type Row = [
  username: string,
  hue: number,
  deep: boolean,
  body: AvatarSpec['body'],
  top: AvatarSpec['top'],
  eyes: AvatarSpec['eyes'],
  mouth: AvatarSpec['mouth'],
  mark: AvatarSpec['mark'],
  gap: number,
  look: number,
  tilt: number,
  flip: boolean,
];
const APPROVED: Row[] = [
  ['mattcoffee_co', 225, true, 'dome', 'mouse', 'dots', 'none', 'plain', 0, -1, 1, true],
  ['julia_fitness', 225, false, 'pebble', 'crest', 'dots', 'smile', 'plain', 0, 1, 0, true],
  ['justemmaa99', 294, false, 'pear', 'none', 'dots', 'none', 'plain', 1, 1, 1, true],
  ['build.jason23', 261, false, 'hill', 'none', 'dots', 'smile', 'spots', 1, 0, 0, false],
  ['music.scott', 278, true, 'pear', 'curl', 'ovals', 'cat', 'plain', 1, -1, 0, false],
  ['nature.sarah2', 309, true, 'pebble', 'cat', 'ovals', 'smile', 'cheeks', 2, 1, -1, false],
  ['a', 309, false, 'pip', 'cat', 'dots', 'none', 'belly', 0, 1, 1, true],
  ['_._', 309, true, 'pebble', 'leaf', 'joy', 'cat', 'belly', 2, 1, 1, true],
  ['instagram', 323, false, 'drop', 'none', 'dots', 'smile', 'cheeks', 1, 0, 0, false],
  ['user_1234567890', 243, false, 'bun', 'bear', 'dots', 'cat', 'spots', 0, 1, -1, true],
  ['explore.natalie', 294, false, 'hill', 'tuft', 'joy', 'smile', 'belly', 2, -1, 0, true],
];

const sample = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/sample-data.json'), 'utf8')
) as {
  accounts: { username: string }[];
};
const sampleSpecs = sample.accounts.map(({ username }) => usernameAvatar(username));

describe('usernameAvatar', () => {
  it.each(APPROVED)(
    'should keep the approved character of %s',
    (username, hue, deep, body, top, eyes, mouth, mark, gap, look, tilt, flip) => {
      expect(usernameAvatar(username)).toEqual({
        hue: expect.objectContaining({ hue }),
        deep,
        body,
        top,
        eyes,
        mouth,
        mark,
        gap,
        look,
        tilt,
        flip,
      });
    }
  );

  // A few names cannot notice a small change of a weight; every account of the sample can.
  it('should keep the approved character of every account of the sample', () => {
    const lines = sample.accounts.map(({ username }) => {
      const { hue, ...parts } = usernameAvatar(username);
      return [username, hue.hue, ...Object.values(parts)].join();
    });
    expect(createHash('sha256').update(lines.join('\n')).digest('hex')).toBe(
      '52c9bb9a1a91e3c361c5baad3c38d0092fb1b0824bc2eee0d39d9aa44059f337'
    );
  });

  it('should not depend on the case of the username', () => {
    expect(usernameAvatar('Julia_Fitness')).toEqual(usernameAvatar('julia_fitness'));
  });

  it('should take any string, an empty one included', () => {
    for (const odd of ['', ' ', '日本語', '👩‍🚀', 'x'.repeat(5000)]) {
      expect(Object.values(usernameAvatar(odd))).not.toContain(undefined);
    }
  });

  it('should give every account of the sample its own character', () => {
    expect(sampleSpecs.length).toBeGreaterThan(1000);
    expect(new Set(sampleSpecs.map(spec => JSON.stringify(spec))).size).toBe(sampleSpecs.length);
  });

  it('should leave the drop bare and keep the four rejected tops off the cloud', () => {
    const topsOf = (body: AvatarSpec['body']) =>
      new Set(sampleSpecs.filter(spec => spec.body === body).map(spec => spec.top));

    expect([...topsOf('drop')]).toEqual(['none']);
    const cloud = topsOf('cloud');
    expect(cloud.size).toBeGreaterThan(5);
    for (const top of ['antenna', 'curl', 'crest', 'leaf'] as const) {
      expect(cloud).not.toContain(top);
      // The control: the sample is large enough to have worn it elsewhere.
      expect(topsOf('pip')).toContain(top);
    }
  });
});
