import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));
vi.mock('@/lib/pro/pro-sheet-opener', () => ({
  openProSheet: vi.fn(),
  onProSheetFailed: vi.fn(() => () => {}),
}));
vi.mock('@/lib/pro/pro-sheet-receipt', () => ({
  openProSheetFromReceipt: vi.fn(),
}));

vi.mock('@/hooks/useProExport');

vi.mock('@/lib/stats', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats')>();
  return {
    ...actual,
    analytics: {
      ...actual.analytics,
      exportClick: vi.fn(),
      exportTriggerViewable: vi.fn(),
      freeExportDownload: vi.fn(),
      exportError: vi.fn(),
    },
  };
});

vi.mock('@/lib/stats/pro-events', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats/pro-events')>();
  return {
    ...actual,
    proTelemetry: { ...actual.proTelemetry, paywallView: vi.fn(), paywallDismiss: vi.fn() },
  };
});

vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
const buildExport = vi.fn();
vi.mock('@/hooks/useExportWorker', () => ({
  useExportWorker: () => ({ buildExport }),
}));

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { onProSheetFailed, openProSheet } from '@/lib/pro/pro-sheet-opener';
import { openProSheetFromReceipt } from '@/lib/pro/pro-sheet-receipt';
import { useProExport } from '@/hooks/useProExport';
import { downloadBlob } from '@/lib/export/download';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { analytics } from '@/lib/stats';

const mockUseProExport = vi.mocked(useProExport);

const defaultProps = {
  fileHash: 'hash1',
  indices: null,
  totalCount: 42,
  filters: [],
  searchApplied: false,
  listState: 'settled' as const,
  listName: resultsEN.lists.all,
};

const triggerLabel = resultsEN.export.trigger;

/** Observed elements, in observe() order, with their observer callbacks. */
let observed: Array<{ element: Element; callback: IntersectionObserverCallback }>;
let realObserver: typeof IntersectionObserver;

/**
 * Hold the trigger half-visible long enough to satisfy the MRC dwell.
 *
 * `isViewable` divides rootHeight by the element's own height, so an entry
 * without a real boundingClientRect can never count — a zero-height element
 * returns false before the ratio is ever compared.
 */
function dwell(): void {
  act(() => {
    for (const { element, callback } of observed) {
      callback(
        [
          {
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: { height: 44 } as DOMRectReadOnly,
            target: element,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver
      );
    }
  });
  act(() => {
    vi.advanceTimersByTime(1000);
  });
}

function unlocked(isUnlocked: boolean) {
  mockUseProExport.mockReturnValue({
    isEnabled: true,
    isUnlocked,
    checkoutState: 'idle',
    startCheckout: vi.fn(),
    resetCheckout: vi.fn(),
  });
}

describe('ResultsExportControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The resume note is written on every capped export and erased by
    // ProSheetMount once the sheet draws (v1.8 · 06); that mount is not here.
    sessionStorage.clear();
    buildExport.mockResolvedValue(new Blob(['<!doctype html>']));
    observed = [];
    realObserver = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(element: Element): void {
        observed.push({ element, callback: this.callback });
      }
      disconnect(): void {
        observed = [];
      }
      unobserve(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = realObserver;
    vi.useRealTimers();
  });

  it('should render nothing when the feature is disabled', () => {
    mockUseProExport.mockReturnValue({
      isEnabled: false,
      isUnlocked: false,
      checkoutState: 'idle',
      startCheckout: vi.fn(),
      resetCheckout: vi.fn(),
    });

    render(<ResultsExportControls {...defaultProps} />);

    expect(screen.queryByRole('button', { name: triggerLabel })).not.toBeInTheDocument();
  });

  it('should render the download button when the feature is enabled', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    expect(screen.getByRole('button', { name: triggerLabel })).toBeInTheDocument();
  });

  // The click now downloads a real file, so the trigger must not look like a
  // purchase. It carried the price only while the click delivered nothing.
  it('should not price the trigger', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    expect(screen.getByRole('button', { name: triggerLabel })).not.toHaveTextContent('$7');
  });

  /**
   * The weight guard.
   *
   * jsdom computes no layout, so it cannot see that this button was a grey
   * outline while a donation card two blocks down ran a gradient, a shadow and
   * a filled-primary CTA. What it can pin is the treatment: one sale nets
   * $5.50 against about $4.90 for a month of all the advertising on this
   * property, and the highest-earning action on the screen gets the one
   * primary rank Apple HIG allows per screen.
   *
   * Token-exact, because the variant also emits `hover:bg-primary/90` and a
   * substring match on "bg-primary" would stay green against `variant="ghost"`.
   */
  it('should dress the trigger as the primary action', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    const classes = screen
      .getByRole('button', { name: triggerLabel })
      .className.split(/\s+/)
      .filter(Boolean);

    expect(classes).toContain('bg-primary');
  });

  /**
   * This button once carried `text-foreground dark:text-primary-foreground`,
   * because `--primary-foreground` on `--primary` measured 3.95:1 in light
   * mode. The token was flipped to near-black in both themes, so the variant
   * now pairs correctly on its own and the local override became the one place
   * in the app that reads its colour from somewhere other than the variant.
   *
   * Neither assertion names the former classes, because a future workaround
   * will pick different ones and the defect is the exception itself, not its
   * spelling. Instead both lean on how `cn()` merges:
   *
   * - a base `text-*` appended by the component EVICTS the variant's own
   *   `text-primary-foreground`, so that class still being present is itself
   *   the proof that no base override was added;
   * - a `dark:text-*` override sits in a different variant group and evicts
   *   nothing, so it has to be barred directly.
   */
  it('should take its label colour from the variant, not a local override', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    const classes = screen
      .getByRole('button', { name: triggerLabel })
      .className.split(/\s+/)
      .filter(Boolean);

    expect(classes).toContain('text-primary-foreground');
    expect(classes.filter(c => c.startsWith('dark:text-'))).toEqual([]);
  });

  it('should outline the trigger and let it fill its cell when asked', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} variant="outline" fullWidth />);

    const trigger = screen.getByRole('button', { name: triggerLabel });
    expect(trigger).toHaveClass('bg-background', 'w-full');
    expect(trigger).not.toHaveClass('bg-primary');
    expect(trigger.parentElement).toHaveClass('items-stretch');
  });

  it('should keep its own width by default', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    const trigger = screen.getByRole('button', { name: triggerLabel });
    expect(trigger).not.toHaveClass('w-full');
    expect(trigger.parentElement).toHaveClass('items-end', 'shrink-0');
  });

  // WCAG 2.5.3 Label in Name: the old icon button carried an aria-label of
  // "Export accounts", which would now override visible text reading
  // "Export · $7" — a voice-control user says what they can see and matches
  // nothing. The visible text must BE the accessible name, not shadow it.
  it('should not override the visible label with an aria-label', () => {
    unlocked(false);

    render(<ResultsExportControls {...defaultProps} />);

    const trigger = screen.getByRole('button', { name: triggerLabel });
    expect(trigger).not.toHaveAttribute('aria-label');
    expect(trigger).toHaveAccessibleName(trigger.textContent?.trim() ?? '');
  });

  // The paywall has no headline string: its heading is the reader's own total
  // with this label under it, and Radix takes the dialog's accessible name from
  // the pair. The label is therefore the probe for "the paywall is open" — it
  // is the only paywall copy that is a plain string with nothing interpolated
  // into it, so a match here cannot pass for the wrong reason.

  // v1.8 · 11 · выбор формата: every click asks for a format first, Pro or not, and
  // nothing is written until the reader picks one.
  describe('the format dialog', () => {
    const d = resultsEN.export.dialog;
    const sampleLabel = d.downloadSample.replace('{{rows}}', String(FREE_EXPORT_ROWS));
    const open = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('button', { name: triggerLabel }));
      await screen.findByRole('heading', { name: d.title });
    };

    it('should open on the click and write nothing yet', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await open(user);

      expect(buildExport).not.toHaveBeenCalled();
      expect(vi.mocked(downloadBlob)).not.toHaveBeenCalled();
      expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
      expect(vi.mocked(analytics.exportClick)).toHaveBeenCalledWith(false);
    });

    it('should offer the free rows and the full file when the list is long', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await open(user);

      expect(screen.getByRole('button', { name: sampleLabel })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: d.upgrade })).toBeInTheDocument();
    });

    // PAYWALL_MIN_ROWS: nothing is withheld from a view that fits, so nothing is pitched.
    it('should offer one free Download for a short list', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      await open(user);

      expect(screen.getByRole('button', { name: d.download })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: d.upgrade })).not.toBeInTheDocument();
    });

    it('should offer one Download to Pro', async () => {
      unlocked(true);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await open(user);

      expect(screen.getByRole('button', { name: d.download })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: sampleLabel })).not.toBeInTheDocument();
      expect(vi.mocked(analytics.exportClick)).toHaveBeenCalledWith(true);
    });

    // v1.8 design §5.2: the Pro sheet never opens by itself after a free download. The
    // receipt leads with a button to it, and that press is marked `afterSave` (E01).
    describe('after a capped free download', () => {
      const saveSample = async (user: ReturnType<typeof userEvent.setup>) => {
        await open(user);
        await user.click(screen.getByRole('button', { name: sampleLabel }));
        await screen.findByText(d.savedTitle);
      };

      it('should open nothing by itself over the receipt', async () => {
        unlocked(false);
        const user = userEvent.setup();
        render(<ResultsExportControls {...defaultProps} />);

        await saveSample(user);
        await new Promise(resolve => setTimeout(resolve, 900));

        expect(screen.getByText(d.savedTitle)).toBeInTheDocument();
        expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
        expect(vi.mocked(openProSheetFromReceipt)).not.toHaveBeenCalled();
      });

      it('should open the sheet from the receipt button, marked as from the receipt', async () => {
        unlocked(false);
        const user = userEvent.setup();
        render(<ResultsExportControls {...defaultProps} />);

        await saveSample(user);
        await user.click(screen.getByRole('button', { name: d.upgrade }));

        expect(vi.mocked(openProSheetFromReceipt)).toHaveBeenCalledWith(defaultProps.totalCount);
        expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
        // The receipt stays under it: closing the sheet lands back on the saved file.
        expect(screen.getByText(d.savedTitle)).toBeInTheDocument();
      });
    });

    // The paid report over the reader's whole view, told to stop at ten: the builder
    // keeps every section's full count only if it is handed the whole view (GH#286 §3.5).
    // The search text never travels — only that one narrowed it.
    it('should describe the reader own filters and search in the sample report', async () => {
      unlocked(false);
      const user = userEvent.setup();
      const rows = Array.from({ length: 200 }, (_, index) => index);

      render(
        <ResultsExportControls
          {...defaultProps}
          indices={rows}
          filters={['notFollowingBack']}
          searchApplied
        />
      );
      await open(user);
      await user.click(screen.getByRole('button', { name: sampleLabel }));

      await waitFor(() => expect(buildExport).toHaveBeenCalled());
      const [request, hash, indices, total] = buildExport.mock.calls[0];
      expect([hash, indices, total]).toEqual([defaultProps.fileHash, rows, 200]);
      expect(request.report.sampleLimit).toBe(FREE_EXPORT_ROWS);
      expect(request.report.strings.scope).toContain(resultsEN.badges.notFollowingBack);
      expect(request.report.strings.searchNarrowed).toBe(resultsEN.export.report.searchNarrowed);
    });

    it('should hand "Full file" to the Pro sheet with the list size, and stay open under it', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await open(user);
      await user.click(screen.getByRole('button', { name: d.upgrade }));

      expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('export', defaultProps.totalCount);
      // Pro opens over the format dialog; closing Pro lands the reader back on it.
      expect(screen.getByRole('heading', { name: d.title })).toBeInTheDocument();
      expect(buildExport).not.toHaveBeenCalled();
      // Written before asking: if the sheet's chunk fails, the reload reopens it.
      expect(JSON.parse(sessionStorage.getItem('export-resume') ?? 'null')).toEqual({
        modal: 'pro',
        fileHash: defaultProps.fileHash,
        rowCount: defaultProps.totalCount,
      });
    });

    // v1.8 · 06: the sheet lives in Layout's mount, outside this control's boundary.
    // A sheet whose chunk failed reports back and lands on the same error line.
    it('should show its error line when the Pro sheet for this export did not load', () => {
      unlocked(false);
      render(<ResultsExportControls {...defaultProps} />);
      const listener = vi.mocked(onProSheetFailed).mock.calls.at(-1)?.[0];

      act(() => listener?.({ kind: 'sheet', source: 'header' }));
      expect(screen.queryByRole('alert')).toBeNull();

      act(() => listener?.({ kind: 'sheet', source: 'export', rowCount: 42 }));
      expect(screen.getByRole('alert')).toHaveTextContent(d.error);
    });
  });

  // How much the file holds is said in the format dialog, where the choice is made.
  // Under the button it wrapped to three lines and crowded the list's count at 360px.
  describe('no caption under the trigger', () => {
    it.each([false, true])('should draw the button alone (unlocked: %s)', isUnlocked => {
      unlocked(isUnlocked);

      const { container } = render(<ResultsExportControls {...defaultProps} />);

      expect(screen.getByRole('button', { name: triggerLabel }).parentElement?.textContent).toBe(
        triggerLabel
      );
      expect(container.textContent).not.toMatch(/first|free/i);
    });
  });

  // Key entry belongs to the paywall and nowhere else. Beside the trigger it
  // was shown to 100% of readers, of whom zero had purchased, and it disclosed
  // that the product is paid from under a button that says only "Export".
  describe('restoring a purchase', () => {
    const keyEntryLabel = resultsEN.export.license.havePurchase;

    it('should not offer key entry beside the trigger', () => {
      unlocked(false);

      render(<ResultsExportControls {...defaultProps} />);

      // Anchored on the trigger being there: a component that rendered nothing
      // at all would satisfy the negative assertion on its own.
      expect(screen.getByRole('button', { name: triggerLabel })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: keyEntryLabel })).not.toBeInTheDocument();
    });

    it('should not offer it beside the trigger to someone already unlocked', () => {
      unlocked(true);

      render(<ResultsExportControls {...defaultProps} />);

      expect(screen.queryByRole('button', { name: keyEntryLabel })).not.toBeInTheDocument();
    });
  });

  it('should not mount any modal before the button is clicked', () => {
    unlocked(true);

    render(<ResultsExportControls {...defaultProps} />);

    expect(screen.queryByText(resultsEN.export.dialog.title)).not.toBeInTheDocument();
  });

  // Once the trigger leaves the sticky bar it is rendered on every load but seen
  // only after a scroll, so /results pageviews stop being a valid CTR
  // denominator. These three assertions are what make the new denominator real.
  describe('viewable impression', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('should not report a viewable impression on mount', () => {
      unlocked(false);

      render(<ResultsExportControls {...defaultProps} />);

      expect(vi.mocked(analytics.exportTriggerViewable)).not.toHaveBeenCalled();
    });

    it('should report one viewable impression after the MRC dwell', () => {
      unlocked(false);

      render(<ResultsExportControls {...defaultProps} />);
      dwell();

      expect(vi.mocked(analytics.exportTriggerViewable)).toHaveBeenCalledTimes(1);
      expect(vi.mocked(analytics.exportTriggerViewable)).toHaveBeenCalledWith(false);
    });

    // A returning purchaser sees this trigger on every visit and will never buy
    // again. Mixing them into the denominator understates the CTR of the people
    // the funnel is actually measuring.
    it('should mark the impression with the unlock state', () => {
      unlocked(true);

      render(<ResultsExportControls {...defaultProps} />);
      dwell();

      expect(vi.mocked(analytics.exportTriggerViewable)).toHaveBeenCalledWith(true);
    });
  });
});
