import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdViewability } from '@/hooks/useAdViewability';
import { useIsClient } from '@/hooks/useIsClient';
import { isSampleRoute } from '@/lib/ads/eligibility';
import { pushAdSlot } from '@/lib/ads/loader';
import { analytics } from '@/lib/analytics';
import { hasProFlag } from '@/lib/pro/pro-flag';
import { cn } from '@/lib/utils';

/**
 * AdSense ad unit format.
 *
 * - `display` — responsive banner. Pinned to `minHeight` in both directions,
 *   so it contributes zero CLS whether or not an ad fills it.
 * - `multiplex` — native grid of related-content tiles. It sizes its own rows,
 *   so `minHeight` only reserves space up front and the unit may grow past it.
 *   Use it at the end of a page, where growth pushes nothing but the footer.
 *
 * No placement currently uses `multiplex`. The one that did — `home_footer`,
 * below the footer CTA — was measured over its first 12 days and removed:
 * 725 impressions returned $0.03 at 2.49% Active View viewable, against 46.8%
 * for the manually placed display units on the same site. The site's own event
 * pipeline agreed independently: 7,392 slot renders produced one viewable
 * event. Below-the-fold multiplex on this layout is not a revenue question,
 * it is a page-weight question. Re-introduce it only against fresh numbers.
 */
export type AdSlotFormat = 'display' | 'multiplex';

export interface AdSlotProps {
  /** Analytics/debug name for this placement (e.g. "home", "results"). */
  name: string;
  /** AdSense ad unit slot ID (from env). When empty, the slot renders nothing. */
  slot: string | undefined;
  /** Ad unit format. Defaults to a responsive display banner. */
  format?: AdSlotFormat;
  /** Reserved height in px for the ad container. */
  minHeight?: number;
  className?: string;
  /**
   * Drawn inside the slot's box, under the unit: the "Remove ads" link. Inside, so
   * it appears only where an ad does (never on /sample, never for a Pro owner, never
   * with the unit unconfigured) and leaves with it.
   */
  footer?: ReactNode;
}

/**
 * How far outside the viewport a slot starts loading. Every placement sits
 * below the fold, so nothing is requested until the reader is heading for it —
 * roughly half a mobile viewport of lead time, enough for the script and the
 * fill to land before the slot is actually on screen.
 */
const LAZY_ROOT_MARGIN = '400px 0px';

/**
 * Ceiling for the ad box, in px.
 *
 * A slot spanning the full content column offers AdSense ~1250px on a desktop
 * viewport, and the fill comes back around 1200 — left-aligned inside the box,
 * leaving a band on the right that nothing will ever occupy. Read as a layout
 * bug, and correctly so: we promised width we cannot fill. Capping the box to
 * what Google actually serves removes the band without shrinking the creative,
 * which is the fix AdSense's own responsive guidance points at. Inert wherever
 * the column is already narrower — every mobile viewport, most of the homepage.
 */
const MAX_AD_WIDTH = 1200;

/** How long a preview placeholder waits before answering, about as long as a real fill. */
const PLACEHOLDER_ANSWER_MS = 800;

/**
 * AdSense ad slot.
 *
 * Renders nothing (null, no reserved space) unless ALL conditions hold:
 * - `VITE_ADSENSE_CLIENT` and the placement `slot` are configured
 * - the current route is not `/sample`
 * - the page is not Pro (`hasProFlag()`, set in `<head>` or by `applyProNow()`)
 *
 * Consent for EEA/UK/CH visitors is handled by Google's certified CMP on top
 * of the ad script — there is no client-side geo-gate.
 *
 * When eligible it reserves space immediately but stays inert until the slot
 * approaches the viewport ({@link LAZY_ROOT_MARGIN}); only then does the `<ins>`
 * element mount, the AdSense script load, and a fill get requested. Readers who
 * never scroll that far pay nothing for Google's script. See
 * {@link AdSlotFormat} for how each format handles the reserved space.
 */
export function AdSlot({
  name,
  slot,
  format = 'display',
  minHeight = 280,
  className,
  footer,
}: AdSlotProps): ReactElement | null {
  const { t } = useTranslation('common');
  const client = import.meta.env.VITE_ADSENSE_CLIENT;
  // Client-only: avoid SSG/hydration mismatch since eligibility depends on
  // the runtime route.
  const mounted = useIsClient();
  const [approaching, setApproaching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pushedRef = useRef(false);
  // Preview builds only: a sized frame instead of AdSense (vite/build-env.ts).
  const placeholder = import.meta.env.VITE_AD_PLACEHOLDERS === '1';
  const [placeholderStatus, setPlaceholderStatus] = useState<'filled' | 'unfilled' | null>(null);

  const eligible = Boolean(client) && Boolean(slot) && !isSampleRoute() && !hasProFlag();

  useEffect(() => {
    if (!mounted || !eligible || approaching) return;

    const container = containerRef.current;
    // Without IntersectionObserver there is no way to tell when the slot is
    // near, so fall back to loading right away rather than never. Note this
    // skews the fill-rate math: `useAdViewability` stays silent under the same
    // condition (see its doc comment), so this path requests a fill — and
    // AdSense counts an impression — while `ad_slot_viewable` never fires for
    // it. The affected population is tiny (browsers without
    // IntersectionObserver), but it inflates the fill rate with no signal to
    // detect it.
    if (!container || typeof IntersectionObserver === 'undefined') {
      setApproaching(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setApproaching(true);
          observer.disconnect();
        }
      },
      { rootMargin: LAZY_ROOT_MARGIN }
    );
    observer.observe(container);

    return () => observer.disconnect();
  }, [mounted, eligible, approaching]);

  useEffect(() => {
    if (!approaching || !eligible || !client) return;
    if (placeholder) {
      // Answer the way AdSense does, a beat after the request, so the frame and the
      // unfilled collapse (styles.css) can be judged on a preview. `?ad=unfilled` asks for
      // the empty answer.
      const id = window.setTimeout(() => {
        const unfilled = new URLSearchParams(window.location.search).get('ad') === 'unfilled';
        setPlaceholderStatus(unfilled ? 'unfilled' : 'filled');
      }, PLACEHOLDER_ANSWER_MS);
      return () => window.clearTimeout(id);
    }
    if (pushedRef.current) return;
    pushedRef.current = true;
    pushAdSlot(client);
  }, [approaching, eligible, client, placeholder]);

  const reportViewable = useCallback(() => {
    analytics.adSlotViewable(name);
  }, [name]);

  // Counts a viewable slot opportunity, not a filled ad: the container keeps
  // its reserved height until AdSense answers. Since 2026-12-03 an unfilled
  // answer collapses the slot (styles.css), so a slot that came back empty
  // before it scrolled into view never counts here. AdSense's impressions
  // divided by this count therefore reads higher than the true fill rate;
  // AdSense's own MATCHED_AD_REQUESTS / AD_REQUESTS is the fill rate.
  useAdViewability(containerRef, approaching, reportViewable);

  if (!mounted || !eligible || !client || !slot) {
    return null;
  }

  const isMultiplex = format === 'multiplex';
  // Unique per instance: three AdSlots render on the homepage alone, and a
  // duplicated id would break the aria-labelledby association below.
  const labelId = `ad-label-${name}`;

  return (
    <div
      className={cn('mx-auto w-full', className)}
      style={{ maxWidth: MAX_AD_WIDTH }}
      data-ad-name={name}
    >
      {/* Required by the distinguishability policy. Small and muted, but it
          must be legible and must not read as our own section heading.
          Colors are measured against this app's page background (--background,
          OKLCH), not a card — every placement sits directly on it. 10px is
          small text, so the exemption for large text (3:1) does not apply;
          it needs the full 4.5:1. Measured: text-zinc-600 on light
          --background ≈7.51:1, text-zinc-400 on dark --background ≈7.92:1.
          The prior zinc-400/zinc-500 pair measured ≈2.6:1 / ≈3.7:1 and failed
          AA on both themes. */}
      <span
        id={labelId}
        className="mb-1 block text-center text-[10px] font-semibold uppercase tracking-widest text-zinc-600 dark:text-zinc-400"
      >
        {t('ads.label')}
      </span>
      {/* A bare div computes to role="generic", which is naming-prohibited —
          aria-labelledby on it would be silently inert. `group` opts it into
          naming without making it a landmark: `region`/`complementary` would
          also work, but as landmarks they'd enter the page's navigation
          structure, putting three ad units alongside the real sections for
          screen-reader users. */}
      <div
        ref={containerRef}
        role="group"
        aria-labelledby={labelId}
        className={cn('flex w-full justify-center', !isMultiplex && 'overflow-hidden')}
        style={{ minHeight }}
      >
        {/* Mounted late on purpose: `adsbygoogle.push({})` fills unprocessed
            `<ins>` elements in document order, so an early-rendered slot
            further up the page would swallow the fill meant for this one. */}
        {approaching && (
          <ins
            className="adsbygoogle"
            style={{
              display: 'block',
              width: '100%',
              maxWidth: MAX_AD_WIDTH,
              // The cap above makes the common mismatch disappear, but a
              // creative can still come back narrower than whatever box it is
              // offered. AdSense's iframe is inline, so this centres it instead
              // of letting it hug the start edge.
              textAlign: 'center',
              ...(isMultiplex ? {} : { height: minHeight }),
            }}
            data-ad-client={client}
            data-ad-slot={slot}
            // A display unit carries no format attributes at all. Under
            // `data-ad-format="auto"` the inline height is only a starting
            // value — AdSense rewrites it to fit whichever creative it picks,
            // which is how a slot reserving 280px rendered 413px tall on a
            // phone and quietly broke the zero-CLS claim this component makes.
            // Width fluid, height pinned, no format attributes is Google's own
            // recipe for a responsive unit whose size the page controls.
            // Multiplex is a different product: it has to declare its format,
            // and it sizes its own grid by design.
            {...(isMultiplex ? { 'data-ad-format': 'autorelaxed' } : {})}
            {...(placeholder && placeholderStatus ? { 'data-ad-status': placeholderStatus } : {})}
          >
            {/* `placeholder` first: a build-time constant, so production drops the frame. */}
            {placeholder && placeholderStatus === 'filled' && (
              <span
                data-ad-placeholder=""
                className="flex h-full items-center justify-center border-2 border-dashed border-zinc-400 bg-zinc-100 text-xs text-zinc-600 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {`Ad placeholder · ${name} · ${minHeight}px`}
              </span>
            )}
          </ins>
        )}
      </div>
      {footer}
    </div>
  );
}
