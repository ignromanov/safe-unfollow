import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  openProSheet,
  openProStatus,
  registerProSheetOpener,
  resetProSheetOpener,
} from '@/lib/pro/pro-sheet-opener';
import { openProSheetFromReceipt } from '@/lib/pro/pro-sheet-receipt';

describe('pro-sheet-opener', () => {
  afterEach(() => {
    resetProSheetOpener();
  });

  it('hands a sheet request to the registered opener', () => {
    const open = vi.fn();
    registerProSheetOpener(open);

    openProSheet('header');

    expect(open).toHaveBeenCalledWith({ kind: 'sheet', source: 'header' });
  });

  it('passes the row count along on the export path', () => {
    const open = vi.fn();
    registerProSheetOpener(open);

    openProSheet('export', 8930);

    expect(open).toHaveBeenCalledWith({ kind: 'sheet', source: 'export', rowCount: 8930 });
  });

  it('passes the daily limit along on the quota path', () => {
    const open = vi.fn();
    registerProSheetOpener(open);

    openProSheet('quota', undefined, 5);

    expect(open).toHaveBeenCalledWith({ kind: 'sheet', source: 'quota', dailyLimit: 5 });
  });

  it('marks the opening from a free receipt, keeping the export source', () => {
    const open = vi.fn();
    registerProSheetOpener(open);

    openProSheetFromReceipt(1284);

    expect(open).toHaveBeenCalledWith({
      kind: 'sheet',
      source: 'export',
      rowCount: 1284,
      afterSave: true,
    });
  });

  it('asks for the status dialog', () => {
    const open = vi.fn();
    registerProSheetOpener(open);

    openProStatus();

    expect(open).toHaveBeenCalledWith({ kind: 'status' });
  });

  // A child's effects run before its parent's, so a page can ask before the
  // mount in Layout has registered. The request waits instead of vanishing.
  it('delivers a request made before anything registered, exactly once', () => {
    openProSheet('expired');
    const open = vi.fn();

    registerProSheetOpener(open);
    const unregister = registerProSheetOpener(open);
    unregister();

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith({ kind: 'sheet', source: 'expired' });
  });

  it('holds requests again once the opener unregisters', () => {
    const first = vi.fn();
    const unregister = registerProSheetOpener(first);
    unregister();

    openProSheet('ads');
    const second = vi.fn();
    registerProSheetOpener(second);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ kind: 'sheet', source: 'ads' });
  });
});
