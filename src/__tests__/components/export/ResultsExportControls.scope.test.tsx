import type { ReactElement } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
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

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { useListName } from '@/components/results/use-list-entry';
import type { BadgeKey } from '@/core/types';
import { useProExport } from '@/hooks/useProExport';
import { openExportDialog } from '@/lib/export/export-opener';
import { rememberExportModal } from '@/lib/export/export-resume';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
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
  listState: 'settled' as const,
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

beforeAll(initRealI18n);

describe('ResultsExportControls: which list is exported', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    buildExport.mockResolvedValue(new Blob(['x']));
    setUnlocked(false);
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
    // The line has said the count: it is not said again, and a short view has no bar either.
    expect(screen.queryByText(/will be exported/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ in this list$/) !== null).toBe(_mode !== 'small');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      _mode === 'small' ? line : /in this list/
    );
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
    // The line says how many of how many: the count is not said a second time.
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('3 of 1,180');
    expect(screen.queryByText(/will be exported/)).not.toBeInTheDocument();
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

  it('opens on the open list after a close, whoever asks for the dialog', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);
    await user.keyboard('{Escape}');

    act(() => openExportDialog());

    expect(await screen.findByText(openListLine)).toBeInTheDocument();
  });

  it('quotes the whole file to the Pro sheet after the switch', async () => {
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} />);
    await openDialog(user);
    await user.click(everyone()!);

    await user.click(screen.getByRole('button', { name: d.upgrade }));

    expect(openProSheet).toHaveBeenCalledWith('export', 1180);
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

/**
 * Two ways in pass the trigger by: "Choose a format" after activation, and the reload that a
 * failed chunk causes. The dialog comes up for both, a payer included, but until the open list
 * has its answer there is nothing to hand over under its name.
 */
describe('ResultsExportControls: a dialog opened before the list has settled', () => {
  const WAYS = {
    opener: () => act(() => openExportDialog()),
    resume: () => {},
  };
  const NOTES = { pending: resultsEN.loading.status, failed: resultsEN.list.errorTitle };
  type Case = [keyof typeof WAYS, keyof typeof NOTES];
  const CASES: Case[] = [
    ['opener', 'pending'],
    ['opener', 'failed'],
    ['resume', 'pending'],
    ['resume', 'failed'],
  ];
  const unsettled = (listState: 'pending' | 'failed', extra = {}) => (
    // The rows of an unanswered list are `null`, which is also how "everyone" is written.
    <ResultsExportControls {...props} indices={null} listState={listState} {...extra} />
  );
  const open = async (way: keyof typeof WAYS, ui: ReactElement) => {
    if (way === 'resume') rememberExportModal({ modal: 'format', fileHash: 'hash1' });
    const view = render(ui);
    WAYS[way]();
    await screen.findByRole('heading', { name: d.title });
    return view;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    buildExport.mockResolvedValue(new Blob(['x']));
    setUnlocked(true);
  });

  it.each(CASES)('says why and exports nothing (%s, %s)', async (way, listState) => {
    await open(way, unsettled(listState));

    const download = screen.getByRole('button', { name: d.download });
    expect(download).toBeDisabled();
    fireEvent.click(download);
    expect(buildExport).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleDescription(NOTES[listState]);
    expect(screen.getByText('Not following back')).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/1,180/);
  });

  it.each(CASES)('works once the list settles, without reopening (%s, %s)', async (way, state) => {
    const user = userEvent.setup();
    const { rerender } = await open(way, unsettled(state));

    rerender(<ResultsExportControls {...props} />);

    expect(screen.getByText(openListLine)).toBeInTheDocument();
    expect(screen.queryByText(NOTES[state])).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: d.download }));
    await waitFor(() => expect(buildExport).toHaveBeenCalled());
    expect(buildExport.mock.calls[0]!.slice(2, 4)).toEqual([rows(150), 150]);
  });

  it.each(CASES)('still hands over everyone when asked to (%s, %s)', async (way, listState) => {
    const user = userEvent.setup();
    await open(way, unsettled(listState));

    await user.click(everyone()!);

    expect(screen.getByText(wholeFileLine)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: d.download }));
    await waitFor(() => expect(buildExport).toHaveBeenCalled());
    const [request, , indices, count] = buildExport.mock.calls[0]!;
    expect([indices, count]).toEqual([null, 1180]);
    expect(request.report.strings.scope).not.toContain(resultsEN.badges.notFollowingBack);
  });

  it('does not sell the full export of an unsettled list', async () => {
    setUnlocked(false);
    await open('opener', unsettled('pending'));

    expect(screen.getByRole('button', { name: sampleLabel })).toBeDisabled();
    expect(screen.getByRole('button', { name: d.upgrade })).toBeDisabled();
  });

  it('counts nothing of the last list while the next one is computed', async () => {
    await open('opener', unsettled('pending', { indices: rows(150) }));

    expect(screen.getByRole('dialog').textContent).not.toMatch(/150/);
    expect(screen.getByRole('button', { name: d.download })).toBeDisabled();
  });

  it('does not call an unsettled search everyone in the file', async () => {
    await open(
      'opener',
      unsettled('pending', { filters: [], searchApplied: true, listName: resultsEN.lists.all })
    );

    expect(screen.queryByText(resultsEN.lists.all)).not.toBeInTheDocument();
  });
});

describe('ResultsExportControls: a list without rows of its own', () => {
  // Whatever the caller says about the list, `null` rows are everyone and may not carry its name.
  it.each([
    ['a filter', { filters: ['notFollowingBack'] as BadgeKey[] }],
    ['a search', { filters: [] as BadgeKey[], searchApplied: true }],
  ])('is not exported as the whole file: %s', async (_, selection) => {
    vi.clearAllMocks();
    setUnlocked(true);
    const user = userEvent.setup();
    render(<ResultsExportControls {...props} {...selection} indices={null} />);
    await openDialog(user);

    await user.click(screen.getByRole('button', { name: d.download }));

    expect(await screen.findByRole('alert')).toHaveTextContent(d.error);
    expect(buildExport).not.toHaveBeenCalled();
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
