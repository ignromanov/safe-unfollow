import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

/**
 * v1.8 · 06: what a tap on Pro, Remove ads or Renew shows while the Pro chunk loads,
 * and when it does not. The chunk is a module factory held at a gate, and every test
 * imports a fresh ProSheetMount, because React caches a lazy() for good.
 */
const chunk = vi.hoisted(() => ({
  gate: Promise.resolve(),
  fail: false,
  reloading: false,
}));

vi.mock('react-i18next', () => createI18nMock(commonEN));
vi.mock('@/lib/stale-chunk-recovery', () => ({
  isStaleChunkReloadPending: () => chunk.reloading,
}));

async function mountFresh() {
  vi.resetModules();
  // doMock, not a hoisted vi.mock: a hoisted factory's result survives resetModules,
  // so the first test's resolved chunk would answer every later one.
  vi.doMock('@/components/pro/ProFlows', async () => {
    await chunk.gate;
    if (chunk.fail) throw new Error('Failed to fetch dynamically imported module');
    return { ProFlows: () => <div role="dialog" aria-label="pro flows" /> };
  });
  const [{ ProSheetMount }, opener] = await Promise.all([
    import('@/components/pro/ProSheetMount'),
    import('@/lib/pro/pro-sheet-opener'),
  ]);
  render(<ProSheetMount />);
  return opener;
}

const loading = () => document.documentElement.classList.contains('su-pro-loading');

describe('ProSheetMount while the Pro chunk loads', () => {
  beforeEach(() => {
    chunk.gate = Promise.resolve();
    chunk.fail = false;
    chunk.reloading = false;
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('su-pro-loading');
  });

  it('marks the page loading from the tap until the sheet is here', async () => {
    let release: () => void = () => {};
    chunk.gate = new Promise(resolve => {
      release = resolve;
    });
    const { openProSheet } = await mountFresh();

    act(() => openProSheet('header'));
    expect(loading()).toBe(true);

    await act(async () => release());
    expect(await screen.findByRole('dialog', { name: 'pro flows' })).toBeInTheDocument();
    expect(loading()).toBe(false);
  });

  it('says the sheet did not load when the header asked for it', async () => {
    chunk.fail = true;
    const { openProSheet } = await mountFresh();

    act(() => openProSheet('header'));

    expect(await screen.findByRole('alert')).toHaveTextContent(commonEN.pro.loadFailed);
    expect(loading()).toBe(false);
  });

  it('hands an export failure to the export control instead of a notice', async () => {
    chunk.fail = true;
    const { onProSheetFailed, openProSheet } = await mountFresh();
    const heard = vi.fn();
    onProSheetFailed(heard);

    act(() => openProSheet('export', 42));

    await vi.waitFor(() =>
      expect(heard).toHaveBeenCalledWith({ kind: 'sheet', source: 'export', rowCount: 42 })
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says nothing while the stale-chunk reload is on its way', async () => {
    chunk.fail = true;
    chunk.reloading = true;
    const { onProSheetFailed, openProSheet } = await mountFresh();
    const heard = vi.fn();
    onProSheetFailed(heard);

    act(() => openProSheet('ads'));

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });
});
