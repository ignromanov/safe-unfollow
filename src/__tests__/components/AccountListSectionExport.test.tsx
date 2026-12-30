import { vi, beforeEach, describe, it, expect } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, screen, waitFor } from '@tests/utils/testUtils';
import { renderWithRouter } from '@/__tests__/test-utils';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { AccountListSection } from '@/components/AccountListSection';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useBadgeCounts } from '@/hooks/useBadgeCounts';
import { useProExport } from '@/hooks/useProExport';
import { downloadBlob } from '@/lib/export/download';
import { openExportDialog } from '@/lib/export/export-opener';
import { resultKeyOf } from '@/lib/stats/filter-session';
import { buildReportContext } from '@/lib/export/report-context';

vi.mock('@/hooks/useAccountFiltering');
vi.mock('@/hooks/useBadgeCounts');
vi.mock('@/hooks/useProExport');
vi.mock('@/lib/export/csv', () => ({ buildExportCsv: vi.fn(async () => new Blob(['csv'])) }));
vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
vi.mock('@/lib/export/report-context', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/export/report-context')>();
  return { ...actual, buildReportContext: vi.fn(actual.buildReportContext) };
});
const buildExportSpy = vi.fn(async (request: unknown) => new Blob([JSON.stringify(request)]));
vi.mock('@/hooks/useExportWorker', () => ({
  useExportWorker: () => ({ buildExport: buildExportSpy }),
}));
vi.mock('@/hooks/useLanguagePrefix', () => ({ useLanguagePrefix: () => '' }));
// The caveat read is not this file's subject; a settled, quiet record lets the page render
// its heading, which waits for that read.
vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => ({
    followRequestsUnreadable: false,
    unreadableOptionalBadges: [],
    truncatedRelationshipFile: 'not-applicable',
    dateZones: null,
    datesStale: false,
    isRead: true,
  }),
}));

vi.mock('@/components/FilterChips', () => ({
  FilterChips: () => <div data-testid="filter-chips" />,
}));
vi.mock('@/components/AccountList', () => ({
  AccountList: () => <div data-testid="account-list" />,
}));

const mockUseAccountFiltering = vi.mocked(useAccountFiltering);
const mockUseProExport = vi.mocked(useProExport);

const defaultProps = {
  fileHash: 'test-hash-123',
  accountCount: 21,
  filename: 'test.zip',
  isSample: false,
};

// Derived from the bundle, not typed out: what is asserted is the announcement (one live
// region, visible, surviving the trigger's absence), not the wording.
const headingText = resultsEN.lists.headline.notFollowingBack_other;
const heading = () => screen.getByRole('heading', { level: 1, name: headingText });

const filterCounts = {
  following: 10,
  followers: 15,
  mutuals: 5,
  notFollowingBack: 3,
  notFollowedBack: 2,
  pending: 1,
  permanent: 0,
  restricted: 0,
  close: 2,
  unfollowed: 4,
  dismissed: 1,
};

const createFilteringMock = () => ({
  query: '',
  setQuery: vi.fn(),
  filteredIndices: [0, 1, 2],
  resultKey: resultKeyOf(['notFollowingBack'], ''),
  isFiltering: false,
  totalCount: 21,
  hasLoadedData: true,
  processingTime: 0,
  listStatus: 'ready',
  retryEngines: vi.fn(),
});

const triggerLabel = resultsEN.export.trigger;

const mockCounts = (countsStatus: 'loading' | 'ready' = 'ready') =>
  vi.mocked(useBadgeCounts).mockReturnValue({ filterCounts, countsStatus, retryCounts: vi.fn() });

beforeEach(() => mockCounts());

const enableExport = () =>
  mockUseProExport.mockReturnValue({ isEnabled: true, isUnlocked: false, startCheckout: vi.fn() });

describe('AccountListSection — Pro Export gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAccountFiltering.mockReturnValue(createFilteringMock());
  });

  it('should not render the export button when the feature is disabled', () => {
    mockUseProExport.mockReturnValue({
      isEnabled: false,
      isUnlocked: false,
      startCheckout: vi.fn(),
    });

    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.queryByRole('button', { name: triggerLabel })).not.toBeInTheDocument();
  });

  it('should render the export button when the feature is enabled', () => {
    enableExport();

    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByRole('button', { name: triggerLabel })).toBeInTheDocument();
  });

  // Sample data is 1,180 generated demo accounts — offering a paid export of it
  // would take money for a file the user has no use for.
  it('should not render the export button for sample data', () => {
    enableExport();

    renderWithRouter(<AccountListSection {...defaultProps} isSample />);

    expect(screen.queryByRole('button', { name: triggerLabel })).not.toBeInTheDocument();
  });
});

describe('AccountListSection — export trigger placement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAccountFiltering.mockReturnValue(createFilteringMock());
    enableExport();
  });

  // Meta names the ZIP after the account owner, and this is the level where that
  // name enters the page as `filename`. Nothing below may let it reach the file.
  it('should not name the downloaded file after the uploaded ZIP', async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <AccountListSection {...defaultProps} filename="instagram-alice_owner-2026-10-01-xyz.zip" />
    );

    await user.click(screen.getByRole('button', { name: triggerLabel }));
    // v1.8 · 11: the format dialog first; its first button downloads, free or paid.
    await user.click(await screen.findByRole('button', { name: /^Download/ }));

    await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
    const [, name] = vi.mocked(downloadBlob).mock.calls[0];
    expect(name).toMatch(/^safeunfollow-\d{4}-\d{2}-\d{2}(-sample)?\.html$/);
    expect(name).not.toContain('alice_owner');
  });

  // The ask used to sit above the list, before the visitor had seen what they
  // came for — the same inversion chunk B corrected when it moved the donation
  // card below the list. Position is asserted through the DOM rather than
  // `order-*` utilities so it is also the order a screen reader announces.
  it('should place the trigger under the heading, before the search field and the list', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    const search = screen.getByPlaceholderText(resultsEN.search.placeholder);
    const trigger = screen.getByRole('button', { name: triggerLabel });
    const list = screen.getByTestId('account-list');

    expect(heading().compareDocumentPosition(trigger)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(trigger.compareDocumentPosition(search)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(search.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  // The sticky bar is ~90px of permanently-occupied viewport under a 64px app
  // header, on a page whose traffic is 84.5% mobile. Two `p-3.5` icon buttons
  // took ~112px from the search field at 390px; only sort keeps its place.
  it('should not keep the trigger inside the sticky bar', () => {
    const { container } = renderWithRouter(<AccountListSection {...defaultProps} />);

    const sticky = container.querySelector('.sticky');
    const trigger = screen.getByRole('button', { name: triggerLabel });

    expect(sticky).not.toBeNull();
    expect(sticky?.contains(trigger)).toBe(false);
  });

  // A visible count and an sr-only live region saying the same thing read the
  // string twice to a screen reader. The visible one carries the live region.
  it('should announce the result count exactly once', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    const announcements = screen.getAllByText(headingText);

    expect(announcements).toHaveLength(1);
    expect(announcements[0]!.closest('[aria-live="polite"]')).not.toBeNull();
    expect(announcements[0]!.closest('.sr-only')).toBeNull();
  });

  // The count is content, not a paid surface: it renders for sample data too,
  // where the trigger deliberately does not.
  it('should keep the count when the trigger is absent', () => {
    renderWithRouter(<AccountListSection {...defaultProps} isSample />);

    expect(heading()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: triggerLabel })).not.toBeInTheDocument();
  });
});

describe('AccountListSection — the search query stays on the screen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAccountFiltering.mockReturnValue({
      ...createFilteringMock(),
      query: 'zzqueryzz',
      resultKey: resultKeyOf(['notFollowingBack'], 'zzqueryzz'),
    });
    mockUseProExport.mockReturnValue({ isEnabled: true, isUnlocked: true, startCheckout: vi.fn() });
  });

  it('should tell the report a search applied without handing it the text', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AccountListSection {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: triggerLabel }));
    // The report is preselected in the format dialog (v1.8 · 11).
    await user.click(await screen.findByRole('button', { name: resultsEN.export.dialog.download }));

    await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
    const args = vi.mocked(buildReportContext).mock.calls[0];
    expect(JSON.stringify(args.slice(1))).not.toContain('zzqueryzz');
    expect(args[1].searchApplied).toBe(true);
    const [blob] = vi.mocked(downloadBlob).mock.calls[0];
    expect(await (blob as Blob).text()).not.toContain('zzqueryzz');
  });
});

describe('AccountListSection — export waits for the list it would export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    enableExport();
  });

  it('should not export the unfiltered list while the filtered list is pending', async () => {
    const user = userEvent.setup();
    mockUseAccountFiltering.mockReturnValue({
      ...createFilteringMock(),
      listStatus: 'loading',
    } as never);
    renderWithRouter(<AccountListSection {...defaultProps} />);

    const trigger = screen.getByRole('button', { name: triggerLabel });
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    await user.click(trigger);

    expect(buildExportSpy).not.toHaveBeenCalled();
    expect(vi.mocked(downloadBlob)).not.toHaveBeenCalled();
  });

  // A search is typed 300 ms before it is asked: until then the rows are those without it.
  it.each([
    ['during the search debounce', { query: 'al' }],
    ['after a failed filter', { listStatus: 'error', filteredIndices: null }],
  ])('should hand over nothing %s, whoever opens the dialog', async (_, state) => {
    mockUseAccountFiltering.mockReturnValue({ ...createFilteringMock(), ...state } as never);
    renderWithRouter(<AccountListSection {...defaultProps} />);
    expect(screen.getByRole('button', { name: triggerLabel })).toHaveAttribute(
      'aria-disabled',
      'true'
    );

    act(() => openExportDialog());

    expect(await screen.findByRole('button', { name: /^Download/ })).toBeDisabled();
  });

  // Before the counts are read no list is open, and `null` indices would export everyone.
  it('should not export before it is known which list is open', () => {
    mockCounts('loading');
    mockUseAccountFiltering.mockReturnValue({
      ...createFilteringMock(),
      filteredIndices: null,
    } as never);
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByTestId('results-columns-skeleton')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: triggerLabel })).not.toBeInTheDocument();
  });
});
