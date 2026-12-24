import { render, renderHook, screen, waitFor } from '@testing-library/react';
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

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { useListName } from '@/components/results/use-list-entry';
import type { BadgeKey } from '@/core/types';
import { useProExport } from '@/hooks/useProExport';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';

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
