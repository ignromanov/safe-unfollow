import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { initRealI18n } from '@tests/utils/real-i18n';

vi.unmock('react-i18next');
vi.mock('@/hooks/useProExport');

const buildExport = vi.fn();
vi.mock('@/hooks/useExportWorker', () => ({
  useExportWorker: () => ({ buildExport }),
}));
vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
vi.mock('@/lib/export/license', () => ({ validateLicense: vi.fn() }));
vi.mock('@/lib/pro/pro-sheet-opener', () => ({
  openProSheet: vi.fn(),
  onProSheetFailed: vi.fn(() => () => {}),
}));
vi.mock('@/lib/export/unlock', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/export/unlock')>()),
  cameFromCheckout: vi.fn(() => false),
}));

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { useListName } from '@/components/results/use-list-entry';
import type { BadgeKey } from '@/core/types';
import { useProExport } from '@/hooks/useProExport';
import { openExportDialog } from '@/lib/export/export-opener';
import { rememberExportModal } from '@/lib/export/export-resume';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { cameFromCheckout } from '@/lib/export/unlock';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

const d = resultsEN.export.dialog;
const sampleLabel = d.downloadSample.replace('{{rows}}', String(FREE_EXPORT_ROWS));
const rows = (length: number) => Array.from({ length }, (_, index) => index);

const props = {
  fileHash: 'hash1',
  indices: rows(150),
  totalCount: 1180,
  filters: ['notFollowingBack'] as BadgeKey[],
  searchApplied: false,
  listName: 'Not following back',
};

function setUnlocked(isUnlocked: boolean) {
  vi.mocked(useProExport).mockReturnValue({
    isEnabled: true,
    isUnlocked,
    checkoutState: 'idle',
    startCheckout: vi.fn(),
    resetCheckout: vi.fn(),
  });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: resultsEN.export.trigger }));
  await screen.findByRole('heading', { name: d.title });
}

const everyone = () => screen.queryByRole('button', { name: d.everyone });
const wholeFileLine = 'Everyone in this file, 1,180 accounts';
const openListLine = 'Not following back, 150 accounts';
const note = () => JSON.parse(sessionStorage.getItem('export-resume') ?? 'null') as unknown;
const leavePage = () => act(() => void window.dispatchEvent(new Event('pagehide')));

beforeAll(initRealI18n);

describe('ResultsExportControls: which list is exported', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    buildExport.mockResolvedValue(new Blob(['x']));
    setUnlocked(false);
    vi.mocked(cameFromCheckout).mockReturnValue(false);
  });

  it.each([
    ['free', false, rows(150), 'Not following back, 150 accounts'],
    ['small', false, rows(1), 'Not following back, 1 account'],
    ['pro', true, rows(150), 'Not following back, 150 accounts'],
  ])('names the list and its count (%s)', async (_mode, isUnlocked, indices, line) => {
    setUnlocked(isUnlocked);
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} indices={indices} />);

    await openDialog(user);

    expect(screen.getByText(line)).toBeInTheDocument();
    expect(everyone()).toHaveClass('min-h-11');
    // What tells the modes apart: only `small` counts in words, only `free` has a sample.
    const counted = screen.queryByText(/will be exported/);
    expect(counted !== null).toBe(_mode === 'small');
    expect(screen.queryByRole('button', { name: sampleLabel }) !== null).toBe(_mode === 'free');
    expect(screen.queryByRole('button', { name: d.upgrade }) !== null).toBe(_mode === 'free');
  });

  it('calls a search without a list a search, not everyone in the file', async () => {
    const user = userEvent.setup();
    render(
      <ResultsExportControls
        {...props}
        indices={rows(3)}
        filters={[]}
        searchApplied
        listName={resultsEN.lists.all}
      />
    );

    await openDialog(user);

    expect(screen.getByText('3 of 1,180')).toBeInTheDocument();
    expect(screen.queryByText(/Everyone in this file, 3/)).not.toBeInTheDocument();
    expect(everyone()).toBeInTheDocument();
  });

  it('keeps the list name when a search narrows an open list', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} indices={rows(3)} searchApplied />);

    await openDialog(user);

    expect(screen.getByText('Not following back, 3 accounts')).toBeInTheDocument();
  });

  it('moves focus to the scope line when the pressed button goes', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);

    everyone()!.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByText(wholeFileLine)).toHaveFocus();
  });

  it('quotes the whole file to the Pro sheet after the switch', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);

    await user.click(screen.getByRole('button', { name: d.upgrade }));

    expect(openProSheet).toHaveBeenCalledWith('export', 1180);
    expect(note()).toEqual({ modal: 'pro', fileHash: 'hash1', rowCount: 1180, wholeFile: true });
  });

  it('exports with no indices and no filters in Pro', async () => {
    setUnlocked(true);
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);

    await user.click(screen.getByRole('button', { name: d.download }));

    await waitFor(() => expect(buildExport).toHaveBeenCalled());
    const [request, , indices, count] = buildExport.mock.calls[0]!;
    expect([indices, count]).toEqual([null, 1180]);
    expect(request.report.sampleLimit).toBeNull();
    expect(request.report.strings.scope).not.toContain(resultsEN.badges.notFollowingBack);
  });

  it('switches to the whole file', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} indices={rows(20)} searchApplied />);
    await openDialog(user);
    expect(screen.queryByRole('button', { name: sampleLabel })).not.toBeInTheDocument();

    await user.click(everyone()!);

    expect(screen.getByText('Everyone in this file, 1,180 accounts')).toBeInTheDocument();
    expect(everyone()).not.toBeInTheDocument();

    // The sample button is what `free` mode shows: the mode followed the list.
    await user.click(screen.getByRole('button', { name: sampleLabel }));
    await waitFor(() => expect(buildExport).toHaveBeenCalled());
    const [request, , indices, count] = buildExport.mock.calls[0]!;
    expect([indices, count]).toEqual([null, 1180]);
    expect(request.report.sampleLimit).toBe(FREE_EXPORT_ROWS);
    expect(request.report.strings.scope).not.toContain(resultsEN.badges.notFollowingBack);
    expect(request.report.strings.searchNarrowed).toBeFalsy();
  });

  it('forgets the switch on close', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} indices={rows(20)} />);
    await openDialog(user);
    await user.click(everyone()!);

    await user.keyboard('{Escape}');
    await openDialog(user);

    expect(screen.getByText('Not following back, 20 accounts')).toBeInTheDocument();
    expect(everyone()).toBeInTheDocument();
  });

  it('offers no switch for the whole file', async () => {
    const user = userEvent.setup();
    render(
      <ResultsExportControls
        {...props}
        indices={null}
        filters={[]}
        listName={resultsEN.lists.all}
      />
    );

    await openDialog(user);

    expect(screen.getByText('Everyone in this file, 1,180 accounts')).toBeInTheDocument();
    expect(everyone()).not.toBeInTheDocument();
  });
});

// Checkout and a stale chunk both leave the page; the choice travels in the resume note.
describe('ResultsExportControls: the whole-file choice across a reload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    setUnlocked(false);
    vi.mocked(cameFromCheckout).mockReturnValue(false);
  });

  it('notes the choice when the page is left with the dialog on the whole file', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await leavePage();
    expect(note()).toBeNull();

    await user.click(everyone()!);
    await leavePage();

    expect(note()).toEqual({ modal: 'format', fileHash: 'hash1', wholeFile: true });
  });

  it('leaves a Pro note that has not been drawn yet', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);
    await user.click(screen.getByRole('button', { name: d.upgrade }));

    await leavePage();

    expect(note()).toMatchObject({ modal: 'pro', wholeFile: true });
  });

  it('drops the choice and its note on a plain close', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);
    await leavePage();

    await user.keyboard('{Escape}');
    await leavePage();

    expect(note()).toBeNull();
    await openDialog(user);
    expect(screen.getByText(openListLine)).toBeInTheDocument();
  });

  it('opens on the open list after a close, whoever asks for the dialog', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);
    await user.keyboard('{Escape}');

    act(() => openExportDialog());

    expect(await screen.findByText(openListLine)).toBeInTheDocument();
  });

  it('reopens the dialog on the whole file', async () => {
    rememberExportModal({ modal: 'format', fileHash: 'hash1', wholeFile: true });

    render(<ResultsExportControls {...props} />);

    expect(await screen.findByText(wholeFileLine)).toBeInTheDocument();
    expect(openProSheet).not.toHaveBeenCalled();
  });

  it('reopens on the open list from a note without the choice', async () => {
    rememberExportModal({ modal: 'format', fileHash: 'hash1' });

    render(<ResultsExportControls {...props} />);

    expect(await screen.findByText(openListLine)).toBeInTheDocument();
  });

  it('puts the Pro sheet back over a dialog on the whole file', async () => {
    rememberExportModal({ modal: 'pro', fileHash: 'hash1', rowCount: 1180, wholeFile: true });
    let dialogWasUp = false;
    vi.mocked(openProSheet).mockImplementationOnce(() => {
      dialogWasUp = screen.queryByText(wholeFileLine) !== null;
    });

    render(<ResultsExportControls {...props} />);

    await waitFor(() => expect(openProSheet).toHaveBeenCalledWith('export', 1180));
    // Asked for once the dialog is up, so it lands on top of it.
    expect(dialogWasUp).toBe(true);
    // Still noted: the sheet's own chunk may fail again.
    expect(note()).toMatchObject({ modal: 'pro', wholeFile: true });
  });

  it('does not stack over the key dialog after checkout, then opens on the whole file', async () => {
    vi.mocked(cameFromCheckout).mockReturnValue(true);
    rememberExportModal({ modal: 'format', fileHash: 'hash1', wholeFile: true });

    render(<ResultsExportControls {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // "Choose a format" on the key dialog.
    act(() => openExportDialog());

    expect(await screen.findByText(wholeFileLine)).toBeInTheDocument();
  });

  it('starts from the open list on a new press of Export after checkout', async () => {
    vi.mocked(cameFromCheckout).mockReturnValue(true);
    rememberExportModal({ modal: 'format', fileHash: 'hash1', wholeFile: true });
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);

    await openDialog(user);

    expect(screen.getByText(openListLine)).toBeInTheDocument();
  });
});

describe('useListName', () => {
  it.each([
    [[], resultsEN.lists.all],
    [['notFollowingBack'], resultsEN.badges.notFollowingBack],
    [['pending'], resultsEN.lists.names.pending],
    [['notFollowingBack', 'mutuals'], '2 filters'],
  ] as [BadgeKey[], string][])('names the selection %j', (filters, name) => {
    const { result } = renderHook(() => useListName(new Set(filters)));

    expect(result.current).toBe(name);
  });
});
