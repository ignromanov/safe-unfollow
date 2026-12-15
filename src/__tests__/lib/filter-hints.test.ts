import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { areFilterHintsHidden, rememberFilterHints } from '@/lib/filter-hints';

describe('filter hints preference', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('shows the hints until the reader hides them', () => {
    expect(areFilterHintsHidden()).toBe(false);
  });

  it('remembers hiding, and leaves nothing behind once they are shown again', () => {
    rememberFilterHints(false);
    expect(areFilterHintsHidden()).toBe(true);

    rememberFilterHints(true);
    expect(areFilterHintsHidden()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  // jsdom's Storage does not dispatch through Storage.prototype, so the object is replaced.
  it('shows the hints, and does not throw, when storage refuses', () => {
    const real = window.localStorage;
    const refuse = (): never => {
      throw new DOMException('denied', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: { getItem: refuse, setItem: refuse, removeItem: refuse },
    });
    try {
      expect(() => rememberFilterHints(false)).not.toThrow();
      expect(() => rememberFilterHints(true)).not.toThrow();
      expect(areFilterHintsHidden()).toBe(false);
    } finally {
      Object.defineProperty(window, 'localStorage', { configurable: true, value: real });
    }
  });
});
