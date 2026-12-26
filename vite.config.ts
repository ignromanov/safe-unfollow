import react from "@vitejs/plugin-react";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vite";
import { buildConfig } from "./vite/build-config";
import {
  assertPassIds,
  buildVersion,
  citationReleaseDate,
  previewAdPlaceholders,
  scrubPreviewEnv,
  sourceUrl,
} from "./vite/build-env";
import { markdownPlugin } from "./vite/markdown";
import { pwaConfig } from "./vite/pwa-config";
import { injectLocalizedMeta } from "./vite/ssg-meta-injector";
import pkg from "./package.json";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Before Vite resolves `import.meta.env`, which it reads from process.env after loading
// this file. See vite/build-env.ts.
scrubPreviewEnv(process.env);
previewAdPlaceholders(process.env);

export default defineConfig({
  // Build version for the Tally feedback hidden field (src/lib/feedback/tally.ts).
  // Workers Builds exposes the commit sha, not `VITE_`-prefixed, so it is read here at
  // build time and inlined — never a runtime env read.
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion(process.env, pkg.version)),
    // The semver, always — `__APP_VERSION__` above resolves to a commit sha in CI builds,
    // which is the wrong shape for `SoftwareApplication.softwareVersion` in the JSON-LD
    // (src/components/OrganizationSchema.tsx). That field held a hand-typed '1.5.0' against a
    // package.json reading '1.6.0' until 2026-09-07.
    __PKG_VERSION__: JSON.stringify(pkg.version),
    // The footer's source link: the built commit, so it is the source of what is running.
    __SOURCE_URL__: JSON.stringify(sourceUrl(process.env)),
    // CITATION.cff's date-released, published as SoftwareApplication.dateModified. Read here
    // so the release date is written once; see vite/build-env.ts.
    __RELEASE_DATE__: JSON.stringify(
      citationReleaseDate(readFileSync(path.join(__dirname, "CITATION.cff"), "utf-8"))
    ),
  },
  plugins: [
    markdownPlugin(),
    react(),
    VitePWA(pwaConfig),
    {
      // `config.env`, not process.env: it also holds what a fork keeps in `.env` files.
      name: "assert-pass-ids",
      apply: "build",
      configResolved(config) {
        assertPassIds(config.env, message => config.logger.warn(message));
      },
    },
    // A viteStaticCopy() of the @fontsource woff2 files into dist/files/ stood here until
    // 2026-08-20. It existed to satisfy the packages' relative `url(./files/…)`, but the
    // stylesheet that carries those urls is emitted at /assets/, so they resolved to
    // /assets/files/ and the copies were never fetched by anything. The packages are now
    // imported from src/main.tsx, which puts them through Vite's asset pipeline and hashes
    // the urls properly — nothing needs copying.
  ],
  base: "/",
  // Include font assets from @fontsource packages
  assetsInclude: ["**/*.woff2", "**/*.woff"],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@tests": path.resolve(__dirname, "src/__tests__"),
    },
  },
  // SSG Configuration
  ssgOptions: {
    // Pages to prerender at build time
    // Client-only pages (results, sample) will be handled by SPA fallback
    // Never "async": the entry looks for #root once, and a cached async script can run before the
    // parser reaches it. The page then stays a dead skeleton. Guarded by
    // src/__tests__/build/entry-script-waits-for-root.test.ts.
    script: "sync",
    formatting: "minify",
    beastiesOptions: {
      // Inline critical CSS and @font-face rules
      inlineFonts: true,     // Inline @font-face rules to resolve font URLs
      preloadFonts: false,   // DISABLED: Causes "preloaded but not used" warnings
      preload: "body",       // Move full CSS to end of <body> (CSP-safe, no inline onload handler)
    },

    // Add the 404 page for the static fallback (`not_found_handling` in wrangler.jsonc). Nothing else is added
    // back here any more: this hook used to append eight `/wizard/step/N`
    // pages per language — 80 of the 90 `/wizard` URLs, every one of them
    // canonicalized to a single page — and the guide is a dialog on /upload
    // now (GH#102). Its deep links are `?guide=1` and `?step=N`; vite-react-ssg
    // prerenders paths, not query strings, so there is nothing to add.
    includedRoutes(paths) {
      return [...paths, '/404'];
    },

    // Hook to inject localized meta tags, canonical, hreflang for each page
    async onPageRendered(route, renderedHTML) {
      return injectLocalizedMeta(route, renderedHTML, __dirname);
    },
    // Note: vite-react-ssg generates 404.html directly at dist root, where Workers looks for it
  },
  build: buildConfig,
});
