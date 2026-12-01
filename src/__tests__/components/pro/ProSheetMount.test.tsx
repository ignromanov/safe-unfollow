import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/pro/ProSheet', () => ({
  ProSheet: (props: { source: string; onManualEntry: () => void }) => (
    <div role="dialog" aria-label={`sheet ${props.source}`}>
      <button onClick={props.onManualEntry}>manual</button>
    </div>
  ),
}));
vi.mock('@/components/pro/ProStatusDialog', () => ({
  ProStatusDialog: (props: { onEnterKey: () => void }) => (
    <div role="dialog" aria-label="status">
      <button onClick={props.onEnterKey}>other key</button>
    </div>
  ),
}));
vi.mock('@/components/export/LicenseDialog', () => ({
  LicenseDialog: (props: { source: string; initialKey: string | null }) => (
    <div role="dialog" aria-label={`license ${props.source} ${String(props.initialKey)}`} />
  ),
}));
vi.mock('@/lib/export/export-resume', () => ({ forgetExportModal: vi.fn() }));
vi.mock('@/lib/stats', () => ({ analytics: { proHeaderClick: vi.fn() } }));

import { ProSheetMount } from '@/components/pro/ProSheetMount';
import { forgetExportModal } from '@/lib/export/export-resume';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';
import { analytics } from '@/lib/stats';
import { openProSheet, openProStatus, resetProSheetOpener } from '@/lib/pro/pro-sheet-opener';

describe('ProSheetMount', () => {
  afterEach(() => {
    resetProSheetOpener();
    vi.clearAllMocks();
  });

  // Review Focus 5: the sheet never opens itself.
  it('renders nothing until something asks', () => {
    const { container } = render(<ProSheetMount />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the sheet with the source it was asked for', async () => {
    render(<ProSheetMount />);

    act(() => openProSheet('ads'));

    expect(await screen.findByRole('dialog', { name: 'sheet ads' })).toBeInTheDocument();
  });

  it('opens the status dialog', async () => {
    render(<ProSheetMount />);

    act(() => openProStatus());

    expect(await screen.findByRole('dialog', { name: 'status' })).toBeInTheDocument();
  });

  it('moves from the sheet to manual key entry', async () => {
    render(<ProSheetMount />);
    act(() => openProSheet('header'));

    await userEvent.setup().click(await screen.findByRole('button', { name: 'manual' }));

    expect(await screen.findByRole('dialog', { name: 'license manual null' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'sheet header' })).toBeNull();
  });

  it('clears the export resume note once the export sheet has drawn', async () => {
    render(<ProSheetMount />);

    act(() => openProSheet('export', 42));

    await screen.findByRole('dialog', { name: 'sheet export' });
    expect(vi.mocked(forgetExportModal)).toHaveBeenCalled();
  });

  it('counts a header press once the sheet opened, with the page it came from', async () => {
    window.history.replaceState({}, '', '/ru/upload');
    render(<ProSheetMount />);

    act(() => openProSheet('header'));

    await screen.findByRole('dialog', { name: 'sheet header' });
    expect(vi.mocked(analytics.proHeaderClick)).toHaveBeenCalledWith('upload');
    expect(vi.mocked(analytics.proHeaderClick)).toHaveBeenCalledTimes(1);
  });

  it('counts no header press for other ways in', async () => {
    render(<ProSheetMount />);

    act(() => openProSheet('ads'));

    await screen.findByRole('dialog', { name: 'sheet ads' });
    expect(vi.mocked(analytics.proHeaderClick)).not.toHaveBeenCalled();
  });

  // Bought in another tab: this tab is Pro without html.su-pro, so a stray
  // "Remove ads" or an export resume must not sell Pro to an owner.
  it('shows a Pro owner the status instead of the sale', async () => {
    localStorage.clear();
    resetUnlockCache();
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'month'
    );
    render(<ProSheetMount />);

    act(() => openProSheet('ads'));

    expect(await screen.findByRole('dialog', { name: 'status' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'sheet ads' })).toBeNull();
    localStorage.clear();
    resetUnlockCache();
  });
});
