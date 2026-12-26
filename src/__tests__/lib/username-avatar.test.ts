import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { usernameAvatar, type AvatarSpec } from '@/lib/username-avatar';

// Taken from the approved mock-up's own generator, not from this module. A red row here means that
// figures readers already know have changed: that is a design decision, not a snapshot to refresh.
type Row = [
  username: string,
  hue: number,
  head: AvatarSpec['head'],
  collar: AvatarSpec['collar'],
  tilt: number,
  shoulders: number,
  face: number,
  shift: number,
  flip: boolean,
  lightFromRight: boolean,
];
const APPROVED: Row[] = [
  ['mattcoffee_co', 323, 'bun', 'shirt', 3, 2, 2, 1, false, false],
  ['julia_fitness', 278, 'bob', 'sweater', 3, 2, 0, 1, true, false],
  ['justemmaa99', 261, 'bun', 'sweater', 4, 0, 0, 1, false, true],
  ['build.jason23', 261, 'bun', 'shirt', 3, 1, 2, 0, false, true],
  ['music.scott', 243, 'bun', 'hoodie', 1, 1, 1, 1, false, true],
  ['nature.sarah2', 309, 'beanie', 'sweater', 1, 0, 2, 1, false, false],
  ['a', 294, 'parting', 'sweater', 2, 2, 1, 2, false, true],
  ['_._', 225, 'beanie', 'hoodie', 1, 2, 2, 1, true, false],
  ['instagram', 261, 'beanie', 'sweater', 3, 1, 1, 1, false, true],
  ['user_1234567890', 309, 'curls', 'shirt', 3, 2, 2, 2, false, true],
  ['explore.natalie', 278, 'afro', 'none', 4, 0, 2, 2, false, false],
];

const sample = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/sample-data.json'), 'utf8')
) as {
  accounts: { username: string }[];
};
const sampleSpecs = sample.accounts.map(({ username }) => usernameAvatar(username));

describe('usernameAvatar', () => {
  it.each(APPROVED)(
    'should keep the approved figure of %s',
    (username, hue, head, collar, tilt, shoulders, face, shift, flip, lightFromRight) => {
      expect(usernameAvatar(username)).toEqual({
        hue: expect.objectContaining({ hue }),
        head,
        collar,
        tilt,
        shoulders,
        face,
        shift,
        flip,
        lightFromRight,
      });
    }
  );

  // A few names cannot notice a small change of a weight; every account of the sample can.
  it('should keep the approved figure of every account of the sample', () => {
    const lines = sample.accounts.map(({ username }) => {
      const { hue, ...parts } = usernameAvatar(username);
      return [username, hue.hue, ...Object.values(parts)].join();
    });
    expect(createHash('sha256').update(lines.join('\n')).digest('hex')).toBe(
      '144dfc06d659ddc83598af5feadc97df44746fc1312d701e21eff357270bbafc'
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

  it('should almost never repeat a figure within the sample', () => {
    expect(sampleSpecs.length).toBeGreaterThan(1000);
    const figures = new Set(sampleSpecs.map(spec => JSON.stringify(spec)));
    expect(figures.size / sampleSpecs.length).toBeGreaterThan(0.99);
  });
});
