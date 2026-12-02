/**
 * The two images a link or a search result may show for a page, named once.
 *
 * Flat string and number exports on purpose: `OrganizationSchema.tsx` imports the card path from
 * here and sits in the entry chunk, where an exported object would drag its alt text along.
 * `vite/ssg-meta-injector.ts` writes the rest of these into every prerendered page.
 *
 * ⛔ **The file name is the cache key.** Meta, Google, Slack and X all key their image caches by
 * URL, so replacing the bytes behind an unchanged name reaches none of them (the January card
 * was still served on /upload after V3 shipped under the same `og-image.png`). To change an
 * image: save it under a NEW name, update the path here, and update the pin in
 * `src/__tests__/assets/preview-image-pins.test.ts`. That test goes red when either one is
 * changed without the other.
 *
 * `index.html` and `docs/_layouts/default.html` cannot import this file and repeat the card
 * path; `preview-image-pins.test.ts` and `docs/serp-presentation.test.ts` keep them equal.
 */

/** Social card: Facebook, WhatsApp, Telegram, X, LinkedIn, Slack, Discord. Text is allowed. */
export const SOCIAL_CARD_PATH = '/og-image-v3.png';
export const SOCIAL_CARD_WIDTH = 1200;
export const SOCIAL_CARD_HEIGHT = 630;

/** One English string on every route: the banner is English, so this describes it truthfully. */
export const SOCIAL_CARD_ALT =
  "SafeUnfollow.app: check Instagram unfollowers without logging in. A phone shows the results list of accounts that don't follow you back.";

/**
 * Search image: `primaryImageOfPage` for Google's thumbnail and Discover. 16:9, at least 1200 px
 * wide, and no headline text (Google's image guidance advises against text in this image).
 */
export const SEARCH_IMAGE_PATH = '/og-search-v1.jpg';
export const SEARCH_IMAGE_WIDTH = 1600;
export const SEARCH_IMAGE_HEIGHT = 900;
