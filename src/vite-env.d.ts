/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** AdSense publisher/client ID (e.g. ca-pub-XXXX). Empty disables all ads. */
  readonly VITE_ADSENSE_CLIENT?: string;
  /** AdSense ad unit slot ID for the low unit on `/`, between the hero and the HowTo section. */
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  /** AdSense ad unit slot ID for the Results placement. */
  readonly VITE_ADSENSE_SLOT_RESULTS?: string;
  /** AdSense ad unit slot ID for the unit at the end of Results. */
  readonly VITE_ADSENSE_SLOT_RESULTS_END?: string;
  /** AdSense ad unit slot ID for the `/upload` body, where the NordVPN block was. */
  readonly VITE_ADSENSE_SLOT_UPLOAD?: string;
  /**
   * '1' on preview builds only (vite/build-env.ts `previewAdPlaceholders`): every ad slot draws a
   * sized frame instead of loading AdSense. Unset in production, where the branch folds away.
   */
  readonly VITE_AD_PLACEHOLDERS?: string;
  /**
   * Dodo Payments checkout URL for Pro Export. Empty disables the export UI.
   * Its hostname also selects the License API mode: a `test.` host routes
   * activation to test.dodopayments.com (see lib/export/license.ts).
   */
  readonly VITE_DODO_CHECKOUT_URL?: string;
  /**
   * Dodo Payments business ID for the self-service Customer Portal login link
   * (`https://customer.dodopayments.com/login/{business_id}`). Optional: when
   * unset, the "Can't find your key?" link is omitted rather than broken.
   */
  readonly VITE_DODO_BUSINESS_ID?: string;
  /** Dodo `product_id` of the 30-day pass. Labels the plan only; `validate` grants Pro. */
  readonly VITE_DODO_PRODUCT_MONTH?: string;
  /** Dodo `product_id` of the 365-day pass. Labels the plan only; `validate` grants Pro. */
  readonly VITE_DODO_PRODUCT_YEAR?: string;
  /**
   * Where the Umami tracker is loaded from. Defaults to the analytics instance
   * directly; the same-origin proxy `/v/script.js` was removed 2026-09-14 because each
   * hop through a (then Vercel) external rewrite billed its own Edge Request. Set this
   * when `TRACKER_SCRIPT_NAME` renames the served file. GH#63.
   */
  readonly VITE_UMAMI_SRC?: string;
  /** Umami website id events are attributed to. GH#63. */
  readonly VITE_UMAMI_WEBSITE_ID?: string;
  /**
   * Where the Umami heatmap recorder is loaded from. Defaults to the analytics
   * instance directly, the same host that serves the tracker. GH#95.
   */
  readonly VITE_UMAMI_RECORDER_SRC?: string;
  /**
   * Base the tracker and the recorder resolve their collect endpoints against.
   * Defaults to the analytics origin. Set this when `COLLECT_API_ENDPOINT` moves the
   * collect path. GH#95.
   */
  readonly VITE_UMAMI_HOST_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/**
 * Build version, inlined by `define` in vite.config.ts: the short commit sha in
 * Workers Builds, `package.json`'s version otherwise. Used as the Tally feedback
 * form's `version` hidden field (src/lib/feedback/tally.ts) — never per-user.
 */
declare const __APP_VERSION__: string;

interface Window {
  /** Set by the `#su-pro-flag` script in `<head>` and by `applyProNow()`: this page is Pro, so no ads or GA4 load. */
  __suPro?: boolean;
}

/**
 * `package.json`'s semver, inlined by `define` in vite.config.ts and vitest.config.ts.
 * Distinct from `__APP_VERSION__`, which becomes a commit sha in CI builds: this one is
 * published as `SoftwareApplication.softwareVersion` in the home page's JSON-LD, where a sha
 * would be a malformed version string.
 */
declare const __PKG_VERSION__: string;

/** The footer's source link: the built commit in CI, the repository elsewhere (`vite/build-env.ts`). */
declare const __SOURCE_URL__: string;

/**
 * `CITATION.cff`'s `date-released`, inlined by `define` in vite.config.ts and vitest.config.ts.
 * Published as `SoftwareApplication.dateModified`: a release date, never a build date.
 */
declare const __RELEASE_DATE__: string;
