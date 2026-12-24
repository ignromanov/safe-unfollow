import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  forgetExportModal,
  hasExportResume,
  rememberExportModal,
  takeExportResume,
} from '@/lib/export/export-resume';

describe('export resume', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hands back the Pro sheet a reload interrupted, once', () => {
    rememberExportModal({ modal: 'pro', fileHash: 'h1', rowCount: 1234 });

    expect(takeExportResume('h1')).toEqual({ modal: 'pro', fileHash: 'h1', rowCount: 1234 });
    // Once: a second mount in the same tab must not reopen a modal the reader closed.
    expect(takeExportResume('h1')).toBeNull();
  });

  // Every reader meets the format dialog first since v1.8 · 11, Pro or not.
  it('hands back the format dialog', () => {
    rememberExportModal({ modal: 'format', fileHash: 'h1' });

    expect(takeExportResume('h1')).toEqual({ modal: 'format', fileHash: 'h1' });
  });

  it('keeps the whole-file choice, and only as the flag it is', () => {
    rememberExportModal({ modal: 'format', fileHash: 'h1', wholeFile: true });
    expect(takeExportResume('h1')).toEqual({ modal: 'format', fileHash: 'h1', wholeFile: true });

    sessionStorage.setItem(
      'export-resume',
      JSON.stringify({ modal: 'pro', fileHash: 'h1', rowCount: 5, wholeFile: 'yes' })
    );
    expect(takeExportResume('h1')).toEqual({ modal: 'pro', fileHash: 'h1', rowCount: 5 });
  });

  it('says whether a modal is still waiting to be drawn', () => {
    expect(hasExportResume()).toBe(false);
    rememberExportModal({ modal: 'format', fileHash: 'h1' });
    expect(hasExportResume()).toBe(true);
  });

  it('leaves nothing to resume once the modal has mounted', () => {
    rememberExportModal({ modal: 'format', fileHash: 'h1' });
    forgetExportModal();

    expect(takeExportResume('h1')).toBeNull();
  });

  // The results page can mount before its file is known, and a reader can load a
  // different export in the same tab. Neither may consume, or be offered, another
  // file's receipt.
  it('does not hand one file’s intent to another, and keeps it for the right one', () => {
    rememberExportModal({ modal: 'pro', fileHash: 'h1', rowCount: 1234 });

    expect(takeExportResume('h2')).toBeNull();
    expect(takeExportResume('h1')).not.toBeNull();
  });

  it.each([
    ['not JSON', '{'],
    ['an unknown modal', JSON.stringify({ modal: 'license', fileHash: 'h1' })],
    ['a Pro sheet without its row count', JSON.stringify({ modal: 'pro', fileHash: 'h1' })],
    ['a non-numeric row count', JSON.stringify({ modal: 'pro', fileHash: 'h1', rowCount: '1234' })],
    // Written by the build before v1.8 · 11 and read after a deploy-time reload: reopening
    // nothing costs one click, guessing a modal from an old shape could open the wrong one.
    ['the old format-dialog value', JSON.stringify({ modal: 'export', fileHash: 'h1' })],
    [
      'the old paywall value',
      JSON.stringify({
        modal: 'paywall',
        fileHash: 'h1',
        saved: { filename: 'safeunfollow-sample.html', total: 1234, capped: true },
      }),
    ],
  ])('ignores %s', (_label, raw) => {
    sessionStorage.setItem('export-resume', raw);

    expect(takeExportResume('h1')).toBeNull();
  });

  // Replaced wholesale: jsdom's Storage does not dispatch through Storage.prototype, so a
  // prototype spy intercepts nothing and this test would pass against real storage.
  it('degrades to "nothing to resume" when storage refuses', () => {
    const real = window.sessionStorage;
    const refuse = (): never => {
      throw new DOMException('denied', 'SecurityError');
    };
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: { getItem: refuse, setItem: refuse, removeItem: refuse },
    });
    try {
      expect(() => rememberExportModal({ modal: 'format', fileHash: 'h1' })).not.toThrow();
      expect(() => forgetExportModal()).not.toThrow();
      expect(takeExportResume('h1')).toBeNull();
    } finally {
      Object.defineProperty(window, 'sessionStorage', { configurable: true, value: real });
    }
  });
});
