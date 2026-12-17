import { beforeEach, describe, expect, it, vi } from 'vitest';

const enqueueEvent = vi.fn();
const trackEvent = vi.fn();
const trackNavigating = vi.fn();
const flushEvents = vi.fn();
vi.mock('@/lib/stats/queue', () => ({
  enqueueEvent: (name: string, data?: unknown) => enqueueEvent(name, data),
  trackNavigating: (name: string, data?: unknown) => trackNavigating(name, data),
  flushEvents: () => flushEvents(),
}));
const trackBeacon = vi.fn();
vi.mock('@/lib/stats/core', () => ({
  trackEvent: (name: string, data?: unknown) => trackEvent(name, data),
  trackBeacon: (name: string, data?: unknown) => trackBeacon(name, data),
}));

import { analytics } from '@/lib/stats/events';
import { proTelemetry } from '@/lib/stats/pro-events';

/**
 * `uploadErrorByCode` had no test of its own until the file size was added to
 * it — it was exercised only through `useFileUpload.test.ts`, which asserts
 * that it was called and with which code, never what the payload contains.
 * That is how a field can be added to an event and nothing notices its shape.
 */
describe('uploadErrorByCode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries the file size as a number, not buried in translated prose', () => {
    analytics.uploadErrorByCode('CORRUPTED_ZIP', 'boom', 863.42);

    expect(enqueueEvent).toHaveBeenCalledWith(
      'upload_error_corrupted_zip',
      expect.objectContaining({ file_size_mb: 863.42 })
    );
  });

  it('rounds the size exactly as fileUploadStart does, so the two cannot disagree', () => {
    analytics.uploadErrorByCode('CORRUPTED_ZIP', 'boom', 863.4267578125);
    analytics.fileUploadStart(863.4267578125);

    const [, errorPayload] = enqueueEvent.mock.calls[0];
    const [, startPayload] = enqueueEvent.mock.calls[1];
    expect(errorPayload.file_size_mb).toBe(startPayload.file_size_mb);
  });

  // The refusal, pinned. `file_hash` rode on all ten upload_error events until
  // 2026-08-21: 12 hex characters derived from the user's own Instagram export,
  // stable across sessions, read by no report. A field a product deliberately
  // refuses needs a test as much as a field it deliberately sends, or the next
  // author reads its absence as an oversight.
  it('sends nothing derived from the export itself', () => {
    analytics.uploadErrorByCode('CORRUPTED_ZIP', 'boom', 863.42);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('file_hash');
    expect(payload).not.toHaveProperty('file_hash_prefix');
  });

  it('omits the size when the failure happened before a file was known', () => {
    analytics.uploadErrorByCode('UPLOAD_CANCELLED', undefined, undefined);

    // Absent and zero must not be the same thing: a 0 would be a real-looking
    // value in a column decisions get made from.
    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('file_size_mb');
  });

  // GH#156 — after PR #152 an HTML markup drift and a JSON schema drift raise
  // the same error series with nothing to tell the two populations apart.
  it('carries the export format an HTML failure was discovered in', () => {
    analytics.uploadErrorByCode('INVALID_DATA_STRUCTURE', 'boom', 12, 'html');

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ format: 'html' });
  });

  it('carries json the same way, so the two populations are comparable', () => {
    analytics.uploadErrorByCode('INVALID_DATA_STRUCTURE', 'boom', 12, 'json');

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ format: 'json' });
  });

  it('omits format rather than fabricating one when nothing was discovered yet', () => {
    analytics.uploadErrorByCode('NOT_ZIP', 'not a zip', 1.5);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('format');
  });
});

describe('fileUploadSuccess format field (GH#156)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries the format of a freshly parsed export', () => {
    analytics.fileUploadSuccess(100, false, 'html');

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ format: 'html' });
  });

  it('omits format on the cache-hit path — nothing was parsed this call', () => {
    analytics.fileUploadSuccess(100, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('format');
  });
});

describe('fileUploadSuccess mixed_relationship_formats field (GH#160)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports a half-merged archive', () => {
    analytics.fileUploadSuccess(100, false, 'json', true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ mixed_relationship_formats: true });
  });

  it('reports a clean archive as false rather than omitting it', () => {
    // `false` has to travel. The rate this field exists to measure is
    // `mixed / observed`, and a field sent only when true has no denominator —
    // absence would mean both "clean" and "never looked".
    analytics.fileUploadSuccess(100, false, 'json', false);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ mixed_relationship_formats: false });
  });

  it('omits it on the cache-hit path, where no archive was analysed', () => {
    analytics.fileUploadSuccess(100, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('mixed_relationship_formats');
  });
});

describe('fileUploadSuccess duplicate_relationship_shards field (GH#160 step 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports a shard supplied by two bases', () => {
    analytics.fileUploadSuccess(100, false, 'json', false, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ duplicate_relationship_shards: true });
  });

  it('reports a clean archive as false rather than omitting it', () => {
    // Same denominator argument as the field above, and the reason this series
    // exists at all: `mixed_relationship_formats` is a format predicate and
    // read 0/3 767 true, while the union it was shipped for needs two BASES.
    analytics.fileUploadSuccess(100, false, 'json', false, false);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ duplicate_relationship_shards: false });
  });

  it('omits it on the cache-hit path, where no archive was analysed', () => {
    analytics.fileUploadSuccess(100, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('duplicate_relationship_shards');
  });
});

describe('fileUploadSuccess archive_scope field (v1.8 task 02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['followers_only', 'extended'] as const)('reports %s', scope => {
    analytics.fileUploadSuccess(100, false, 'json', false, false, undefined, scope);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).toMatchObject({ archive_scope: scope });
  });

  it('omits it on the cache-hit path, where no archive was analysed', () => {
    analytics.fileUploadSuccess(100, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('archive_scope');
  });
});

describe('optionalFileFormatDrift format field (GH#156)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries the export format the drift was found in', () => {
    analytics.optionalFileFormatDrift('INVALID_UNFOLLOWED_FORMAT', 'html');

    expect(trackEvent).toHaveBeenCalledWith('optional_file_format_drift', {
      file_code: 'INVALID_UNFOLLOWED_FORMAT',
      format: 'html',
    });
  });

  it('omits format when the caller has none to give', () => {
    analytics.optionalFileFormatDrift('INVALID_UNFOLLOWED_FORMAT');

    expect(trackEvent).toHaveBeenCalledWith('optional_file_format_drift', {
      file_code: 'INVALID_UNFOLLOWED_FORMAT',
    });
  });
});

describe('relationshipSkewVerdict format field (GH#156)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries the export format the verdict was reached on', () => {
    analytics.relationshipSkewVerdict('insufficient-data', 'html');

    expect(trackEvent).toHaveBeenCalledWith('relationship_skew_verdict', {
      verdict: 'insufficient-data',
      format: 'html',
    });
  });

  it('omits format when the caller has none to give', () => {
    analytics.relationshipSkewVerdict('no-skew');

    expect(trackEvent).toHaveBeenCalledWith('relationship_skew_verdict', {
      verdict: 'no-skew',
    });
  });
});

/**
 * GH#156, the blocked half. `insufficient-data` has at least three causes and
 * only `dates_fitted: false` names the locale-driven one — a real date that a
 * fitted month table still could not read, as opposed to too few timestamps
 * or rows that never matched the date shape at all.
 */
describe('relationshipSkewVerdict dates_fitted field (GH#156)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries dates_fitted false when a required file could not date itself', () => {
    analytics.relationshipSkewVerdict('insufficient-data', 'html', false);

    expect(trackEvent).toHaveBeenCalledWith('relationship_skew_verdict', {
      verdict: 'insufficient-data',
      format: 'html',
      dates_fitted: false,
    });
  });

  it('carries dates_fitted true on a clean HTML parse, so the field has a denominator', () => {
    analytics.relationshipSkewVerdict('no-skew', 'html', true);

    expect(trackEvent).toHaveBeenCalledWith('relationship_skew_verdict', {
      verdict: 'no-skew',
      format: 'html',
      dates_fitted: true,
    });
  });

  it('omits dates_fitted for a JSON export rather than fabricating a value', () => {
    analytics.relationshipSkewVerdict('insufficient-data', 'json');

    const [, payload] = trackEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('dates_fitted');
  });
});

/**
 * The per-toggle event is gone: `filter_toggle` was 31 520 event rows and
 * 94 560 payload rows, and one `filter_session_summary` per session carries the
 * same four findings.
 *
 * This block is what the deleted `filterToggle source field` describe was: the
 * gate on the accumulator-to-PAYLOAD mapping. The suites for FilterChips and
 * AccountListSection assert what the accumulator holds; nothing there can see
 * the event name, the JSON serialisation, the null flattening, or the transport.
 * A comment claiming they covered it was a restatement, not a gate — rename any
 * key here, or regress the transport to `trackEvent`, and both of those suites
 * stay green.
 */
describe('filterSessionSummary payload and transport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const summary = {
    id: 'abc123',
    filtersUsed: { unfollowed: 2, pending: 1 },
    maxActive: 3,
    arrivedWith: 1,
    arrivedFrom: 'landing-unfollowers',
    reachedEmpty: true,
    toggleCount: 4,
    sourceMix: { chip: 3, stat_card: 1 },
  } as const;

  it('sends every field under the name the dashboard reads', () => {
    analytics.filterSessionSummary({ ...summary }, 2);

    expect(trackBeacon).toHaveBeenCalledWith('filter_session_summary', {
      filter_session_id: 'abc123',
      seq: 2,
      // Maps go over as JSON strings: Umami stores one row per payload key, and
      // a key per badge would put the row count back where this task found it.
      filters_used: '{"unfollowed":2,"pending":1}',
      max_active: 3,
      arrived_with: 1,
      arrived_from: 'landing-unfollowers',
      reached_empty: true,
      toggle_count: 4,
      source_mix: '{"chip":3,"stat_card":1}',
    });
  });

  it('flattens an absent arrival source to an empty string, not to null', () => {
    // `trackBeacon`'s payload type admits string | number | boolean and nothing
    // else, so a null would be a type error at the call site and a silently
    // dropped column if it ever reached the wire.
    analytics.filterSessionSummary({ ...summary, arrivedFrom: null }, 0);

    expect(trackBeacon).toHaveBeenCalledWith(
      'filter_session_summary',
      expect.objectContaining({ arrived_from: '' })
    );
  });

  /**
   * The transport is the whole reason this event is not on `trackEvent` like its
   * neighbour `resultsClicksSummary`. `trackEvent` calls `window.umami.track()`:
   * an ordinary request with no `keepalive`, freely cancelled when the page goes
   * away — and this event fires on the way out, all-or-nothing, once per session.
   */
  it('rides the request that survives page unload, and neither of the other two', () => {
    analytics.filterSessionSummary({ ...summary }, 0);

    expect(trackBeacon).toHaveBeenCalledTimes(1);
    expect(trackEvent).not.toHaveBeenCalled();
    expect(enqueueEvent).not.toHaveBeenCalled();
  });
});

/**
 * GH#286 §7.7. `export_format`, not `format`: upload events already use `format`
 * for the archive's shape, where `'html'` means an HTML Instagram export, so a
 * query on `format='html'` without an event filter would mix the two.
 */
describe('freeExportDownload export_format (GH#286)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('names the format of the file handed over, under its own key', () => {
    analytics.freeExportDownload(true, 'html');

    expect(trackEvent).toHaveBeenCalledWith('free_export_download', {
      capped: true,
      export_format: 'html',
    });
  });
});

describe('searchPerform', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carries unfiltered_count when it was measured', () => {
    analytics.searchPerform(5, 0, 100, true, 2);

    expect(enqueueEvent).toHaveBeenCalledWith('search_perform', {
      query_length: 5,
      result_count: 0,
      total_count: 100,
      has_filters_active: true,
      unfiltered_count: 2,
    });
  });

  it('omits unfiltered_count when it was not measured, rather than sending 0', () => {
    analytics.searchPerform(5, 3, 100, true);

    const [, payload] = enqueueEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('unfiltered_count');
  });
});

describe('returnUpload (T5 / v1.8 task 09)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends only days_since_last and never a file hash prefix', () => {
    analytics.returnUpload(7);

    expect(trackEvent).toHaveBeenCalledWith('return_upload', {
      days_since_last: 7,
    });
    const [, payload] = trackEvent.mock.calls[0];
    expect(payload).not.toHaveProperty('file_hash_prefix');
    expect(payload).not.toHaveProperty('file_hash');
  });
});

/**
 * v1.8 · 09: where the Pro sheet was opened from rides on every paywall step,
 * and `row_count` only on the export path — the header and the ads link open
 * the sheet with no list in hand, and a count there would be a number about
 * nothing (absent, never zero).
 */
describe('Pro sheet funnel sources', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends paywall_view from the header with no row count', () => {
    proTelemetry.paywallView('en', 'header');

    expect(enqueueEvent).toHaveBeenCalledWith('paywall_view', { locale: 'en', source: 'header' });
  });

  it('carries the row count on the export path', () => {
    proTelemetry.paywallView('en', 'export', 42);

    expect(enqueueEvent).toHaveBeenCalledWith('paywall_view', {
      locale: 'en',
      source: 'export',
      row_count: 42,
    });
  });

  it('drops a row count handed to a non-export source', () => {
    proTelemetry.paywallView('en', 'header', 42);
    proTelemetry.checkoutStart('en', 'header', 'year', 42);
    expect(enqueueEvent).toHaveBeenCalledWith('paywall_view', { locale: 'en', source: 'header' });
    expect(trackNavigating).toHaveBeenCalledWith('checkout_start', {
      locale: 'en',
      source: 'header',
      plan: 'year',
    });

    proTelemetry.paywallView('en', 'ads', 42);
    proTelemetry.paywallDismiss('en', 'expired', 'year', 1_000, 42);

    expect(enqueueEvent).toHaveBeenCalledWith('paywall_view', { locale: 'en', source: 'ads' });
    expect(enqueueEvent).toHaveBeenCalledWith('paywall_dismiss', {
      locale: 'en',
      source: 'expired',
      plan: 'year',
      open_for: '0-2',
    });
  });

  // Absent on every other way in, so the source = export series stays comparable.
  it('marks only the opening from the free receipt, on the view and the dismissal', () => {
    proTelemetry.paywallView('en', 'export', 42, true);
    proTelemetry.paywallDismiss('en', 'export', 'year', 1_000, 42, true);
    proTelemetry.paywallView('en', 'export', 42);

    expect(enqueueEvent).toHaveBeenNthCalledWith(1, 'paywall_view', {
      locale: 'en',
      source: 'export',
      row_count: 42,
      after_save: true,
    });
    expect(enqueueEvent).toHaveBeenNthCalledWith(2, 'paywall_dismiss', {
      locale: 'en',
      source: 'export',
      plan: 'year',
      open_for: '0-2',
      row_count: 42,
      after_save: true,
    });
    expect(enqueueEvent).toHaveBeenNthCalledWith(3, 'paywall_view', {
      locale: 'en',
      source: 'export',
      row_count: 42,
    });
  });

  // Only the literal true marks the receipt; false and undefined add no key at all.
  it('never sends after_save unless it is true', () => {
    proTelemetry.paywallView('en', 'export', 42, false as never);
    proTelemetry.paywallDismiss('en', 'export', 'year', 1_000, 42, false as never);
    proTelemetry.checkoutStart('en', 'export', 'month', 42, false as never);
    proTelemetry.paywallView('en', 'export', 42, undefined);
    proTelemetry.paywallDismiss('en', 'export', 'year', 1_000, 42, undefined);
    proTelemetry.checkoutStart('en', 'export', 'month', 42, undefined);

    for (const call of [...enqueueEvent.mock.calls, ...trackNavigating.mock.calls]) {
      expect(call[1]).not.toHaveProperty('after_save');
    }
    expect(enqueueEvent).toHaveBeenCalledTimes(4);
    expect(trackNavigating).toHaveBeenCalledTimes(2);
  });

  it.each([
    [0, '0-2'],
    [2_900, '0-2'],
    [3_000, '3-9'],
    [9_999, '3-9'],
    [10_000, '10-29'],
    [29_999, '10-29'],
    [30_000, '30+'],
  ])('sends %i ms open as the range %s, never the number', (openMs, range) => {
    proTelemetry.paywallDismiss('en', 'quota', 'month', openMs);

    expect(enqueueEvent).toHaveBeenCalledWith('paywall_dismiss', {
      locale: 'en',
      source: 'quota',
      plan: 'month',
      open_for: range,
    });
  });

  it('sends paywall_dismiss with the dimensions of the view, the pass and the time open', () => {
    proTelemetry.paywallDismiss('id', 'export', 'year', 1_000, 8930);

    expect(enqueueEvent).toHaveBeenCalledWith('paywall_dismiss', {
      locale: 'id',
      source: 'export',
      plan: 'year',
      open_for: '0-2',
      row_count: 8930,
    });
  });

  it('sends checkout_start with the source and the pass', () => {
    proTelemetry.checkoutStart('en', 'export', 'year', 42);
    proTelemetry.checkoutStart('en', 'header', 'month');

    expect(trackNavigating).toHaveBeenCalledWith('checkout_start', {
      locale: 'en',
      source: 'export',
      plan: 'year',
      row_count: 42,
    });
    expect(trackNavigating).toHaveBeenCalledWith('checkout_start', {
      locale: 'en',
      source: 'header',
      plan: 'month',
    });
  });

  // A checkout begun in the sheet opened from the receipt, so its payments can be counted.
  it('marks checkout_start from the receipt opening, and only that one', () => {
    proTelemetry.checkoutStart('en', 'export', 'month', 42, true);
    proTelemetry.checkoutStart('en', 'export', 'month', 42);

    expect(trackNavigating).toHaveBeenNthCalledWith(1, 'checkout_start', {
      locale: 'en',
      source: 'export',
      plan: 'month',
      row_count: 42,
      after_save: true,
    });
    expect(trackNavigating).toHaveBeenNthCalledWith(2, 'checkout_start', {
      locale: 'en',
      source: 'export',
      plan: 'month',
      row_count: 42,
    });
  });

  it('queues the header click with its page', () => {
    analytics.proHeaderClick('home');

    expect(enqueueEvent).toHaveBeenCalledWith('pro_header_click', { page: 'home' });
    expect(trackEvent).not.toHaveBeenCalled();
  });
});
