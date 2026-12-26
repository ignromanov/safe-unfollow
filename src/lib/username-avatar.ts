/**
 * The character drawn beside a username: the same name always gives the same one, on the
 * prerendered page and in the browser. No network, no storage, no randomness.
 *
 * ⛔ Frozen once released. The parts, their order, their weights and the order of the draws below
 * decide every face, so any edit changes the ones readers already know.
 */

const BODIES = ['pip', 'dome', 'ball', 'bun', 'pear', 'pebble', 'cloud', 'drop', 'hill'] as const;
const TOPS = [
  'none',
  'cat',
  'fox',
  'bear',
  'bunny',
  'bentEar',
  'dog',
  'antenna',
  'twoAntennae',
  'sprout',
  'tuft',
  'curl',
  'mouse',
  'crest',
  'leaf',
] as const;
const EYES = ['dots', 'joy', 'calm', 'ovals', 'wink'] as const;
const MOUTHS = ['none', 'smile', 'cat'] as const;
const MARKS = ['plain', 'belly', 'spots', 'cheeks'] as const;

const BODY_WEIGHTS = [3, 3, 3, 3, 3, 3, 3, 1, 3];
const EYE_WEIGHTS = [5, 3, 2, 3, 2];
const MOUTH_WEIGHTS = [4, 3, 2];
const MARK_WEIGHTS = [4, 2, 1.5, 2];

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

export type AvatarBody = (typeof BODIES)[number];
export type AvatarTop = (typeof TOPS)[number];
export type AvatarEyes = (typeof EYES)[number];
export type AvatarMouth = (typeof MOUTHS)[number];
export type AvatarMark = (typeof MARKS)[number];

export interface AvatarSpec {
  hue: AvatarHue;
  /** The body is a shade darker, so neighbours of one hue still differ. */
  deep: boolean;
  body: AvatarBody;
  top: AvatarTop;
  eyes: AvatarEyes;
  mouth: AvatarMouth;
  mark: AvatarMark;
  /** How far apart the eyes are: 0, 1 or 2. */
  gap: number;
  /** Where the eyes look: -1, 0 or 1. */
  look: number;
  /** Which way the figure leans: -1, 0 or 1. */
  tilt: number;
  flip: boolean;
}

/** On a cloud these read as something else entirely (design review, 2026-12-24). */
const NOT_ON_A_CLOUD: readonly AvatarTop[] = ['antenna', 'curl', 'crest', 'leaf'];

/** FNV-1a with the murmur3 finaliser, so names that differ by one letter land far apart. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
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

function wearable(body: AvatarBody, top: AvatarTop): AvatarTop {
  if (body === 'drop') return 'none';
  return body === 'cloud' && NOT_ON_A_CLOUD.includes(top) ? 'none' : top;
}

export function usernameAvatar(username: string): AvatarSpec {
  const next = sequence(hash(username.toLowerCase()));
  const below = (n: number): number => Math.floor(next() * n);

  // One draw per line, in this order: the order is part of what is frozen.
  const hue = at(AVATAR_HUES, below(AVATAR_HUES.length));
  const deep = below(2) === 1;
  const body = weighted(next, BODIES, BODY_WEIGHTS);
  const top = at(TOPS, below(TOPS.length));
  const eyes = weighted(next, EYES, EYE_WEIGHTS);
  const mouth = weighted(next, MOUTHS, MOUTH_WEIGHTS);
  const mark = weighted(next, MARKS, MARK_WEIGHTS);
  const gap = below(3);
  const look = below(3) - 1;
  const tilt = below(3) - 1;
  const flip = below(2) === 1;

  return { hue, deep, body, top: wearable(body, top), eyes, mouth, mark, gap, look, tilt, flip };
}
