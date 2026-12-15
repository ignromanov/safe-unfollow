/**
 * What the build reads from the CI it runs in. Workers Builds injects `WORKERS_CI_*`
 * (developers.cloudflare.com/workers/ci-cd/builds/configuration/#environment-variables).
 */
type Env = Record<string, string | undefined>;

/** The production branch: the one whose builds `wrangler deploy` promotes. */
export const PRODUCTION_BRANCH = 'main';

/**
 * Short commit sha on Workers Builds, `package.json`'s version anywhere else.
 */
export function buildVersion(env: Env, pkgVersion: string): string {
  return env.WORKERS_CI_COMMIT_SHA?.slice(0, 7) || pkgVersion;
}

const REPOSITORY_URL = 'https://github.com/ignromanov/safe-unfollow';

/**
 * Where the footer's "view source" link points. AGPL-3.0 §13 asks that a network user be
 * offered the source of the version they are running, so a CI build links its own commit.
 * A local build has no commit to name and links the repository.
 */
export function sourceUrl(env: Env): string {
  const sha = env.WORKERS_CI_COMMIT_SHA?.slice(0, 7);
  return sha ? `${REPOSITORY_URL}/tree/${sha}` : REPOSITORY_URL;
}

/**
 * Drops the variables a preview build must not inherit.
 *
 * Vercel scoped `VITE_UMAMI_WEBSITE_ID` to Production; Workers Builds hands the same
 * build variables to every branch. A preview built with it writes its sessions into the
 * dataset the live numbers are read from — the exact failure `umami-loader.ts` documents.
 * Absence is the safe state, so it is removed for every Workers Builds branch but main.
 *
 * Mutates `env` in place: it is called on `process.env` before Vite reads it.
 */
export function scrubPreviewEnv(env: Env): void {
  const branch = env.WORKERS_CI_BRANCH;
  if (branch && branch !== PRODUCTION_BRANCH) {
    delete env.VITE_UMAMI_WEBSITE_ID;
  }
}

/** The product id of each pass. Empty, that pass's pay button cannot open a checkout. */
const PASS_ID_VARS = ['VITE_DODO_PRODUCT_MONTH', 'VITE_DODO_PRODUCT_YEAR'] as const;

/**
 * Stops a build that would sell passes it cannot open.
 *
 * With a checkout URL and no product id, `buildCheckoutUrl` returns null and the reader is told
 * to check their connection. A live build throws. A test-mode build only warns: the `develop`
 * preview leaves the year id out on purpose, so the failed state can be seen (operator,
 * 2026-12-15). No checkout URL is not an error: such a build sells nothing.
 */
export function assertPassIds(env: Env, warn: (message: string) => void): void {
  const checkout = env.VITE_DODO_CHECKOUT_URL?.trim();
  if (!checkout) return;
  const missing = PASS_ID_VARS.filter(name => !env[name]?.trim());
  if (missing.length === 0) return;

  const message = `VITE_DODO_CHECKOUT_URL is set, but these are empty: ${missing.join(', ')}. The pay button for those passes cannot work.`;
  if (!checkout.startsWith('https://test.')) throw new Error(message);
  warn(message);
}

/** Every ad unit's slot variable. A preview fills each one, or that unit renders nothing. */
export const AD_SLOT_VARS = [
  'VITE_ADSENSE_SLOT_HOME',
  'VITE_ADSENSE_SLOT_RESULTS',
  'VITE_ADSENSE_SLOT_UPLOAD',
] as const;

/**
 * Shows a sized frame in every ad slot of a preview build, in place of AdSense.
 *
 * A preview has no AdSense ids, so every unit rendered nothing and a layout change around an ad
 * could not be seen before release (operator, 2026-12-03). Real ids would not help: workers.dev
 * is not a site on the AdSense account, and our own clicks and views there are invalid traffic.
 * So the build replaces whatever ids it inherited with placeholder values and sets
 * `VITE_AD_PLACEHOLDERS`; `AdSlot` then draws the frame and never loads adsbygoogle.js.
 * Main and local builds are left alone.
 *
 * Mutates `env` in place, like `scrubPreviewEnv`.
 */
export function previewAdPlaceholders(env: Env): void {
  const branch = env.WORKERS_CI_BRANCH;
  if (!branch || branch === PRODUCTION_BRANCH) return;
  env.VITE_AD_PLACEHOLDERS = '1';
  env.VITE_ADSENSE_CLIENT = 'ca-pub-preview';
  for (const name of AD_SLOT_VARS) env[name] = 'preview';
}

/**
 * `date-released` from `CITATION.cff`, the one place the release date is written. Published as
 * `SoftwareApplication.dateModified` (src/components/OrganizationSchema.tsx), so the JSON-LD
 * freshness date moves with a release and never with a build — a build-date `dateModified`
 * would claim a change on every deploy.
 */
export function citationReleaseDate(citation: string): string {
  const date = /^date-released:\s*'?(\d{4}-\d{2}-\d{2})'?\s*$/m.exec(citation)?.[1];
  if (!date) throw new Error('CITATION.cff carries no date-released in YYYY-MM-DD form');
  return date;
}
