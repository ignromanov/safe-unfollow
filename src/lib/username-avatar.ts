/**
 * The figure drawn beside a username: the same name always gives the same one, on the
 * prerendered page and in the browser. No network, no storage, no randomness.
 *
 * We do not know the person, so nobody has a face, and the outline comes from a hash: it says
 * nothing about who they are.
 *
 * ⛔ Frozen once released. The parts, their order, their weights and the order of the draws below
 * decide every figure, so any edit changes the ones readers already know.
 */

const HEADS = [
  'bare',
  'crop',
  'quiff',
  'parting',
  'curls',
  'afro',
  'bob',
  'waves',
  'bun',
  'ponytail',
  'beanie',
  'cap',
  'hat',
] as const;
const COLLARS = ['none', 'sweater', 'shirt', 'hoodie'] as const;

const HEAD_WEIGHTS = [1.6, 3, 3, 2.6, 3, 2, 2.4, 2.2, 1.8, 2, 2.4, 2, 1.4];
const COLLAR_WEIGHTS = [3, 2, 2, 1.8];

export interface AvatarHue {
  /** Degrees on the OKLCH wheel. */
  hue: number;
  /** Share of the full chroma: cyan and pink look louder than violet at equal chroma. */
  chroma: number;
}

export const AVATAR_HUES: readonly AvatarHue[] = [
  { hue: 225, chroma: 0.72 },
  { hue: 243, chroma: 0.86 },
  { hue: 261, chroma: 1 },
  { hue: 278, chroma: 1 },
  { hue: 294, chroma: 0.97 },
  { hue: 309, chroma: 0.9 },
  { hue: 323, chroma: 0.82 },
];

export type AvatarHead = (typeof HEADS)[number];
export type AvatarCollar = (typeof COLLARS)[number];

export interface AvatarSpec {
  hue: AvatarHue;
  /** Hair or headwear: what tells one outline from another. */
  head: AvatarHead;
  collar: AvatarCollar;
  /** How the head leans: 0 to 4, upright at 2. */
  tilt: number;
  /** Width of the shoulders: 0, 1 or 2. */
  shoulders: number;
  /** Shape of the face: 0, 1 or 2. */
  face: number;
  /** Where the figure stands in the tile: 0, 1 or 2, the middle at 1. */
  shift: number;
  /** The head is mirrored. */
  flip: boolean;
  /** The light falls from the right, not from the left. */
  lightFromRight: boolean;
}

/** FNV-1a. The sequence below mixes it, so names that differ by one letter land far apart. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** mulberry32: a repeatable sequence of numbers in [0, 1) from one seed. */
function sequence(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every caller draws the index from the length of the same list, so it is always in range. */
function at<T>(items: readonly T[], index: number): T {
  return items[index] as T;
}

function weighted<T>(next: () => number, items: readonly T[], weights: readonly number[]): T {
  let x = next() * weights.reduce((sum, weight) => sum + weight, 0);
  const index = weights.findIndex(weight => (x -= weight) < 0);
  return at(items, Math.max(index, 0));
}

export function usernameAvatar(username: string): AvatarSpec {
  const next = sequence(hash(username.toLowerCase()));
  const below = (n: number): number => Math.floor(next() * n);

  // One draw per line, in this order: the order is part of what is frozen.
  const hue = at(AVATAR_HUES, below(AVATAR_HUES.length));
  const head = weighted(next, HEADS, HEAD_WEIGHTS);
  const collar = weighted(next, COLLARS, COLLAR_WEIGHTS);
  const tilt = below(5);
  const shoulders = below(3);
  const face = below(3);
  const flip = below(2) === 1;
  const lightFromRight = below(2) === 1;
  const shift = below(3);

  return { hue, head, collar, tilt, shoulders, face, shift, flip, lightFromRight };
}
