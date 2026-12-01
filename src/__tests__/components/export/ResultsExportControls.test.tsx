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

vi.mock('@/hooks/useProExport');

vi.mock('@/lib/stats', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats')>();
  return {
    ...actual,
    analytics: {
      ...actual.analytics,
      exportClick: vi.fn(),
      paywallView: vi.fn(),
      paywallDismiss: vi.fn(),
      exportTriggerViewable: vi.fn(),
      freeExportDownload: vi.fn(),
      exportError: vi.fn(),
    },
  };
});

// Mocked only so a test can prove nothing reaches it: the free path builds the
// report through the worker and has no CSV fallback (GH#286 design §7.5).
vi.mock('@/lib/export/csv', () => ({ buildExportCsv: vi.fn() }));
vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
const buildExport = vi.fn();
vi.mock('@/hooks/useExportWorker', () => ({
  useExportWorker: () => ({ buildExport }),
}));

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { onProSheetFailed, openProSheet } from '@/lib/pro/pro-sheet-opener';
import { useProExport } from '@/hooks/useProExport';
import { buildExportCsv } from '@/lib/export/csv';
import { downloadBlob } from '@/lib/export/download';
import { exportFilename } from '@/lib/export/filename';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { analytics } from '@/lib/stats';

const mockUseProExport = vi.mocked(useProExport);

const defaultProps = {
  fileHash: 'hash1',
  indices: null,
  totalCount: 42,
  filters: [],
  searchApplied: false,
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

  describe('the free sample', () => {
    it('should download a capped file and only then ask for money', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());

      // The paid report over the reader's whole view, told to stop at ten. The
      // builder picks the ten in report order and keeps every section's full
      // count — which it can only do if it is handed the whole view, not a
      // pre-cut slice of storage indices (GH#286 design §3.5).
      expect(buildExport).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'html',
          report: expect.objectContaining({ sampleLimit: FREE_EXPORT_ROWS }),
        }),
        defaultProps.fileHash,
        null,
        defaultProps.totalCount
      );
      expect(vi.mocked(analytics.freeExportDownload)).toHaveBeenCalledWith(true, 'html');
      // v1.8 · 06: the Pro sheet, opened with the view's total; it counts its
      // own view when it draws, so this control no longer does.
      await waitFor(() =>
        expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('export', defaultProps.totalCount)
      );
      expect(vi.mocked(analytics.paywallView)).not.toHaveBeenCalled();
      // The receipt that used to sit in the paywall: the file is named here,
      // because an iOS download can be silent.
      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(vi.mocked(analytics.exportClick)).toHaveBeenCalledWith(false);
    });

    // 59 sessions collected two or more unrequested sample CSVs, and one
    // collected nine, because nothing remembered that the ten rows had
    // already been written for this view. The cap is on the file, not on the
    // offer: the paywall still opens on every press, against the receipt that
    // already exists, and only the second write is suppressed.
    it('should write the sample once per view, however often Export is pressed', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));
      await waitFor(() => expect(vi.mocked(openProSheet)).toHaveBeenCalledTimes(1));

      await user.click(screen.getByRole('button', { name: triggerLabel }));
      await waitFor(() => expect(vi.mocked(openProSheet)).toHaveBeenCalledTimes(2));

      // The sheet came back both times; the file was written once.
      expect(vi.mocked(downloadBlob)).toHaveBeenCalledOnce();
      expect(vi.mocked(analytics.freeExportDownload)).toHaveBeenCalledOnce();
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
      expect(screen.getByRole('alert')).toHaveTextContent(resultsEN.export.dialog.error);
    });

    // A file that stops short must say so somewhere durable. The modal is gone
    // the moment it is dismissed; the filename is still there next week.
    it('should mark the capped file in its name', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      await waitFor(() =>
        expect(vi.mocked(downloadBlob)).toHaveBeenCalledWith(
          expect.any(Blob),
          expect.stringMatching(/^safeunfollow-\d{4}-\d{2}-\d{2}-sample\.html$/)
        )
      );
    });

    // Nothing is being withheld from a view that already fits, so there is
    // nothing to sell and the file is not a sample. Pitching one anyway would
    // claim there is more, about a file the reader can open and count.
    it('should hand over the whole view untouched when it fits, and skip the pitch', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      await waitFor(() =>
        expect(vi.mocked(downloadBlob)).toHaveBeenCalledWith(
          expect.any(Blob),
          expect.stringMatching(/^safeunfollow-\d{4}-\d{2}-\d{2}\.html$/)
        )
      );
      expect(buildExport).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'html',
          report: expect.objectContaining({ sampleLimit: null }),
        }),
        defaultProps.fileHash,
        [4, 8, 15],
        defaultProps.totalCount
      );
      expect(vi.mocked(analytics.freeExportDownload)).toHaveBeenCalledWith(false, 'html');
      expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
      expect(vi.mocked(analytics.paywallView)).not.toHaveBeenCalled();
    });

    // Without this the uncapped path gives no feedback whatsoever: no paywall
    // opens, and the only evidence of the click is a file the browser may have
    // saved without saying so.
    it('should announce the saved file when the whole view fits', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      const status = await screen.findByRole('status');

      expect(status).toHaveTextContent(
        resultsEN.export.saved.full
          .replace('{{filename}}', exportFilename('html', { sample: false }))
          .replace('{{total}}', '3')
      );
    });

    // A receipt left over from the previous run describes a file that is no
    // longer the newest one in the Downloads folder — the reader reconciles it
    // against the wrong file, which is exactly the confusion it exists to end.
    it('should drop the previous receipt when another export starts', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      const trigger = screen.getByRole('button', { name: triggerLabel });

      await user.click(trigger);
      await screen.findByRole('status');

      let release: (blob: Blob) => void = () => {};
      buildExport.mockReturnValueOnce(
        new Promise<Blob>(resolve => {
          release = resolve;
        })
      );

      await user.click(trigger);

      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      release(new Blob(['<!doctype html>']));
      await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    });

    // The sample is the paid report's first page, so it has to say what view it
    // is a page of. The search text never travels — only that one narrowed it.
    it('should describe the reader own filters and search in the report', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(
        <ResultsExportControls
          {...defaultProps}
          indices={[4, 8, 15]}
          filters={['notFollowingBack']}
          searchApplied
        />
      );
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      await waitFor(() => expect(buildExport).toHaveBeenCalled());
      const [request] = buildExport.mock.calls[0];
      expect(request.report.strings.scope).toContain(resultsEN.badges.notFollowingBack);
      expect(request.report.strings.searchNarrowed).toBe(resultsEN.export.report.searchNarrowed);
      expect(request.report.lang).toBe('en');
    });

    // A dead click is the worst outcome here: it is the step the whole funnel
    // narrows to, and IndexedDB on this codebase has a known no-timeout hang.
    it('should surface a failure instead of silently doing nothing', async () => {
      unlocked(false);
      buildExport.mockRejectedValueOnce(new Error('idb gone'));
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));

      expect(await screen.findByRole('alert')).toHaveTextContent(resultsEN.export.dialog.error);
      expect(vi.mocked(analytics.exportError)).toHaveBeenCalledWith('html');
      // No fallback to a CSV sample: a reader handed a different file than the
      // one the paywall describes is a silently wrong file, and a fallback
      // would also hide a failing device from the click → download guard.
      expect(vi.mocked(downloadBlob)).not.toHaveBeenCalled();
      expect(vi.mocked(buildExportCsv)).not.toHaveBeenCalled();
      expect(vi.mocked(analytics.freeExportDownload)).not.toHaveBeenCalled();
      expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
    });

    // Clicking again *after* a finished export is legitimate and must keep
    // working; what must not happen is a second build starting while the first
    // is still in flight, which on a slow IndexedDB read is a wide window.
    it('should not start a second build while one is in flight', async () => {
      unlocked(false);
      let release: (blob: Blob) => void = () => {};
      buildExport.mockReturnValueOnce(
        new Promise<Blob>(resolve => {
          release = resolve;
        })
      );
      const user = userEvent.setup();

      // A view that fits under the cap, so no paywall opens: Radix marks the
      // page `pointer-events: none` behind an open dialog, which would mask
      // whether the control itself had been released.
      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      const trigger = screen.getByRole('button', { name: triggerLabel });

      await user.click(trigger);

      // First layer: the button is out of reach while the build runs.
      expect(trigger).toBeDisabled();
      expect(trigger).toHaveAttribute('aria-busy', 'true');

      // Second layer: even reaching past that — a keyboard or a programmatic
      // dispatch, neither of which respects `pointer-events: none` — starts
      // nothing, because the guard is a ref rather than the render state.
      await userEvent.setup({ pointerEventsCheck: 0 }).click(trigger);

      expect(buildExport).toHaveBeenCalledTimes(1);
      expect(vi.mocked(analytics.exportClick)).toHaveBeenCalledTimes(1);

      release(new Blob(['<!doctype html>']));

      // Waiting on the button rather than on the download: the file lands one
      // render before the control releases, and a second export is legitimate
      // only once it has.
      await waitFor(() => expect(trigger).toBeEnabled());
      expect(vi.mocked(downloadBlob)).toHaveBeenCalledTimes(1);

      await user.click(trigger);
      await waitFor(() => expect(buildExport).toHaveBeenCalledTimes(2));
    });
  });

  // Answers the one uncertainty a reader has before the first click — what it
  // costs — and only there: gone once the reader has evidence either way.
  describe('the free hint', () => {
    const freeHint = resultsEN.export.freeHint.replace('{{rows}}', String(FREE_EXPORT_ROWS));

    it('should show before the first click, to a reader who has not paid', () => {
      unlocked(false);

      render(<ResultsExportControls {...defaultProps} />);

      expect(screen.getByText(freeHint)).toBeInTheDocument();
    });

    // The operator's rule: a buyer told their click is free is being told
    // something irrelevant.
    it('should not show once unlocked', () => {
      unlocked(true);

      render(<ResultsExportControls {...defaultProps} />);

      expect(screen.queryByText(freeHint)).not.toBeInTheDocument();
    });

    // Added by this seat, not the operator: an uncapped receipt says "all
    // {{total}} rows" right below this line, and "the first {{rows}}" above it
    // would then be false.
    it('should not show once a receipt is on screen', async () => {
      unlocked(false);
      const user = userEvent.setup();

      render(<ResultsExportControls {...defaultProps} indices={[4, 8, 15]} />);
      await user.click(screen.getByRole('button', { name: triggerLabel }));
      await screen.findByRole('status');

      expect(screen.queryByText(freeHint)).not.toBeInTheDocument();
    });
  });

  it('should open the export dialog when unlocked', async () => {
    unlocked(true);
    const user = userEvent.setup();

    render(<ResultsExportControls {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: triggerLabel }));

    expect(await screen.findByText(resultsEN.export.dialog.title)).toBeInTheDocument();
    expect(vi.mocked(analytics.paywallView)).not.toHaveBeenCalled();
    expect(vi.mocked(analytics.exportClick)).toHaveBeenCalledWith(true);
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
    expect(screen.queryByText(resultsEN.export.paywall.listLabel)).not.toBeInTheDocument();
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
