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
vi.mock('@/lib/stats/core', () => ({
  trackEvent: (name: string, data?: unknown) => trackEvent(name, data),
}));

import { analytics } from '@/lib/stats/events';
import { proTelemetry } from '@/lib/stats/pro-events';
import { recordCTA } from '@/lib/stats/cta-capture';

describe('promo impression batching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('queues the ad viewable impression instead of sending it immediately', () => {
    analytics.adSlotViewable('results');

    expect(enqueueEvent).toHaveBeenCalledWith('ad_slot_viewable', { slot: 'results' });
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('queues loading tip impressions — three of them fire inside one parse', () => {
    analytics.loadingTipImpression('local-processing', 0, 800);
    analytics.loadingTipImpression('nordvpn', 1, 950);
    analytics.loadingTipImpression('revoke-access', 2, 1100);

    expect(enqueueEvent).toHaveBeenCalledTimes(3);
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('queues the feedback prompt viewable impression', () => {
    analytics.feedbackPromptViewable();

    expect(enqueueEvent).toHaveBeenCalledWith('feedback_prompt_viewable', undefined);
  });

  it('queues the rescue plan impression', () => {
    analytics.rescuePlanImpression('critical', 'large', 4200, 37.5);

    expect(enqueueEvent).toHaveBeenCalledWith('rescue_plan_impression', {
      severity: 'critical',
      size: 'large',
      segment: 'critical_large',
      account_count: 4200,
      unfollowed_percent: 37.5,
    });
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('keeps new-tab clicks on the immediate path — they must not wait for a batch', () => {
    analytics.affiliateBlockClick('nordvpn_global');

    expect(trackEvent).toHaveBeenCalledWith('affiliate_block_click', {
      offer_id: 'nordvpn_global',
    });
    expect(enqueueEvent).not.toHaveBeenCalled();
  });

  it('leaves new-tab clicks on trackEvent — a _blank click never unloads this page', () => {
    analytics.linkClick('docs');

    expect(trackEvent).toHaveBeenCalledWith('link_click', { link_type: 'docs' });
    expect(trackNavigating).not.toHaveBeenCalled();
  });

  describe('same-tab navigations', () => {
    it('sends checkout_start over the keepalive path — the redirect would cancel it', () => {
      proTelemetry.checkoutStart('en', 'export', 'month', 42);

      expect(trackNavigating).toHaveBeenCalledWith('checkout_start', {
        locale: 'en',
        source: 'export',
        plan: 'month',
        row_count: 42,
      });
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it('sends language_change over the keepalive path — it precedes a full reload', () => {
      analytics.languageChange('id');

      expect(trackNavigating).toHaveBeenCalledWith('language_change', { language: 'id' });
      expect(trackEvent).not.toHaveBeenCalled();
    });
  });

  describe('paywall funnel dimensions', () => {
    it('carries locale and row_count on every step of the funnel', () => {
      proTelemetry.paywallView('id', 'export', 8930);
      proTelemetry.checkoutStart('id', 'export', 'month', 8930);

      expect(enqueueEvent).toHaveBeenCalledWith('paywall_view', {
        locale: 'id',
        source: 'export',
        row_count: 8930,
      });
      expect(trackNavigating).toHaveBeenCalledWith('checkout_start', {
        locale: 'id',
        source: 'export',
        plan: 'month',
        row_count: 8930,
      });
    });

    // The view is an impression and precedes no navigation, so it belongs on
    // the batch path — which also means it is gated on the same thing
    // checkout_start is gated on, and the ratio between them divides one
    // population rather than two.
    it('puts the dismiss on the same path as the view it is divided by', () => {
      proTelemetry.paywallDismiss('en', 'export', 'year', 1_000, 42);

      expect(enqueueEvent).toHaveBeenCalledWith('paywall_dismiss', {
        locale: 'en',
        source: 'export',
        plan: 'year',
        open_for: '0-2',
        row_count: 42,
      });
      expect(trackEvent).not.toHaveBeenCalled();
    });
  });

  // Edge Requests are billed per request that reaches the CDN, and a cache HIT
  // is billed like a MISS. These events unload nothing and are divided by
  // nothing that sits on another path, so one request for the page's set is as
  // good as one request each. New-tab clicks, same-tab navigations and rare
  // diagnostics deliberately stay where they are — see the cases above.
  describe('in-page telemetry that costs one request per event', () => {
    it('queues the install prompt and its outcome on one path, so the ratio divides one population', () => {
      analytics.pwaInstallPrompt();
      analytics.pwaInstalled();

      expect(enqueueEvent).toHaveBeenNthCalledWith(1, 'pwa_install_prompt', undefined);
      expect(enqueueEvent).toHaveBeenNthCalledWith(2, 'pwa_installed', undefined);
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it('queues guide_open, carrying the gesture and the named section', () => {
      analytics.guideOpen('accordion');
      analytics.guideOpen('url', 3);

      expect(enqueueEvent).toHaveBeenNthCalledWith(1, 'guide_open', { source: 'accordion' });
      expect(enqueueEvent).toHaveBeenNthCalledWith(2, 'guide_open', {
        source: 'url',
        step_id: 3,
      });
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it('queues in-page interactions, which fire repeatedly inside one page life', () => {
      analytics.filterClearAll(3);
      analytics.searchPerform(4, 10, 100, false);
      analytics.faqExpand(2);
      analytics.themeToggle('dark');

      expect(enqueueEvent).toHaveBeenNthCalledWith(1, 'filter_clear_all', {
        previous_count: 3,
      });
      expect(enqueueEvent).toHaveBeenNthCalledWith(2, 'search_perform', {
        query_length: 4,
        result_count: 10,
        total_count: 100,
        has_filters_active: false,
      });
      expect(enqueueEvent).toHaveBeenNthCalledWith(3, 'faq_expand', { question_id: 2 });
      expect(enqueueEvent).toHaveBeenNthCalledWith(4, 'theme_toggle', { mode: 'dark' });
      expect(trackEvent).not.toHaveBeenCalled();
    });

    // The four hero CTAs are PrefixedLink, i.e. react-router Link: the click is
    // preventDefault + pushState, so the document never unloads and there is no
    // in-flight request to cancel. The route change that follows drains the
    // queue on the next tick (useEventQueueFlush), so nothing waits either.
    // Contrast with checkout_start, which precedes a real `location.href`.
    it('queues the hero CTAs — an SPA link unloads nothing, and the route change drains the queue', () => {
      recordCTA('guide');
      recordCTA('sample');
      recordCTA('upload_direct');
      recordCTA('continue');

      expect(enqueueEvent).toHaveBeenNthCalledWith(1, 'hero_cta_guide', undefined);
      expect(enqueueEvent).toHaveBeenNthCalledWith(2, 'hero_cta_sample', undefined);
      expect(enqueueEvent).toHaveBeenNthCalledWith(3, 'hero_cta_upload_direct', undefined);
      expect(enqueueEvent).toHaveBeenNthCalledWith(4, 'hero_cta_continue', undefined);
      expect(trackEvent).not.toHaveBeenCalled();
      expect(trackNavigating).not.toHaveBeenCalled();
    });

    // searchPerform had a GH#123 gate removed; guideOpen is new to this series
    // and was unsampled from birth (R8) rather than having one removed. A
    // batched flush is one request whatever it carries, so the volume argument
    // that justified a gate does not apply on this transport for either — and
    // both are read as counts, which sampling harms rather than helps. The
    // worst roll must still report.
    //
    // guideSectionView was a third until it was retired on 2026-10-21 — see
    // the describe below. `filterToggle` was a fourth until its series ended;
    // its replacement, `filter_session_summary`, is unsampled for the same
    // reason but rides `trackBeacon` rather than the queue, so it is gated
    // where it lives — `src/__tests__/hooks/useTimeOnResults.test.tsx`.
    it('reports the batched events on any roll — nothing samples them', () => {
      const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);

      analytics.searchPerform(4, 10, 100, false);
      analytics.guideOpen('accordion');

      expect(enqueueEvent).toHaveBeenCalledTimes(2);
      random.mockRestore();
    });
  });

  // guide_section_view was retired on 2026-10-21: one row per section per
  // scroll made it 23% of every website_event row, and the free analytics
  // database filled up. Its first_view_in_tab marker went with it — the
  // emitter was that helper's only caller.
  describe('guide section view', () => {
    it('is no longer an emitter', () => {
      expect(analytics).not.toHaveProperty('guideSectionView');
    });
  });

  // The upload funnel moves as one unit or not at all. `file_upload_success`
  // is divided by `file_upload_start`, and every `upload_error_<code>` is
  // reported against that same denominator, so a split gate would divide the
  // 70.5% success rate across two populations — the defect c026b6a closed.
  // Moving all of them keeps one gate, and correlated loss leaves the ratio
  // unbiased where independent loss of a success would understate it.
  describe('upload funnel', () => {
    it('queues every step of one upload attempt on one gate', () => {
      analytics.uploadClick();
      analytics.fileUploadStart(12.5);
      analytics.fileUploadSuccess(4200, false);
      analytics.uploadParseDuration(900, 'success');

      const queued = enqueueEvent.mock.calls.map(([name]) => name);
      expect(queued).toEqual([
        'upload_click',
        'file_upload_start',
        'file_upload_success',
        'upload_parse_duration',
      ]);
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it('queues the error code on the same gate as the start it is divided by', () => {
      analytics.uploadErrorByCode('HTML_FORMAT', 'not a json export');

      expect(enqueueEvent).toHaveBeenCalledWith('upload_error_html_format', {
        error_message: 'not a json export',
      });
      expect(trackEvent).not.toHaveBeenCalled();
    });

    it('flushes on the error, because the error path navigates nowhere to trigger one', () => {
      analytics.uploadErrorByCode('HTML_FORMAT');

      expect(flushEvents).toHaveBeenCalledTimes(1);
    });

    it('does not flush on the success path — the route change to /results already does', () => {
      analytics.fileUploadSuccess(4200, false);

      expect(flushEvents).not.toHaveBeenCalled();
    });
  });

  it('applies no sampling to impressions', () => {
    // Reconciliation against the AdSense dashboard needs 1:1 counts, and
    // AdSense does not sample its own numbers for us to correct against.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);

    analytics.adSlotViewable('results');
    analytics.feedbackPromptViewable();

    expect(enqueueEvent).toHaveBeenCalledTimes(2);
    random.mockRestore();
  });
});
