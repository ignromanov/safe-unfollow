import { describe, expect, it } from 'vitest';

const files = import.meta.glob<{ cleanup: { actions: Record<string, string> } }>(
  '../../locales/*/results.json',
  { eager: true, import: 'default' }
);

/** What a third of the queue card holds at 360px wide, in the button's 12px bold. */
const LONGEST_WORD = 12;

/** The answers a list can put first, so they stand in the narrow row of three. */
const FIRST_ANSWERS = ['unfollowed', 'removed', 'followed', 'requestCancelled'];

describe('the first answers of the cleanup queue', () => {
  it.each(Object.entries(files))('should have no word wider than its button: %s', (_, results) => {
    for (const key of FIRST_ANSWERS) {
      const label = results.cleanup.actions[key];
      expect(label, key).toBeTruthy();
      // A soft hyphen (U+00AD) is a place where the browser may break a long word.
      for (const word of label.split(/[\s\u00ad]+/)) {
        expect(word.length, `${key}: ${word}`).toBeLessThanOrEqual(LONGEST_WORD);
      }
    }
  });
});
