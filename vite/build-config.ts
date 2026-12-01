import type { BuildOptions } from 'vite';

/**
 * One chunk per language (`locale-<lang>-<hash>.js`).
 *
 * Matches both the per-language bundle entry (`src/locales/bundles/<lang>.ts`) and its
 * imported JSON namespace files (`src/locales/<lang>/<ns>.json`) so Vite always emits
 * exactly one chunk per language for `vite/ssg-meta-injector.ts` to modulepreload.
 */
function getLocaleChunk(id: string): string | undefined {
  const bundleMatch = /[/\\]src[/\\]locales[/\\]bundle-([a-z-]+)\.ts$/.exec(id);
  if (bundleMatch) return `locale-${bundleMatch[1]}`;

  const jsonMatch = /[/\\]src[/\\]locales[/\\]([a-z-]+)[/\\][a-z]+\.json$/.exec(id);
  return jsonMatch ? `locale-${jsonMatch[1]}` : undefined;
}

/**
 * Production build configuration with optimizations
 * - No source maps: see `sourcemap` below
 * - Terser minification with console.log removal
 * - Per-language locale chunking; route-level Rollup auto-splitting keeps
 *   Radix UI, tailwind-merge, and route-specific Lucide icons out of the
 *   initial load for routes that do not use them.
 */
export const buildConfig: BuildOptions = {
  // No source maps in production: measured 2.71x the size of the code they map, ~20% of a
  // deployment, and /assets/*.js.map served publicly. `drop_console` means nothing consumes
  // them. Reopen this if an error reporter is ever wired up.
  sourcemap: false,
  // Optimize bundle size
  minify: 'terser',
  terserOptions: {
    compress: {
      drop_console: true, // Remove console.log in production
      drop_debugger: true, // Remove debugger statements
    },
  },
  // Prevent JS file generation during build
  emptyOutDir: true,
  // Rollup options for better tree shaking
  rollupOptions: {
    // Exclude test files from build
    external: id => {
      return id.includes('.test.') || id.includes('.spec.') || id.includes('__tests__');
    },
    output: {
      // Only pin locale chunks manually (see `getLocaleChunk` and `locale-preload.test.ts`).
      // Previous manual chunks (`radix-core`, `icons`, `utils`) forced Radix UI, all Lucide
      // icons across every lazy route, and `tailwind-merge` onto every initial page load.
      // Leaving library code to Rollup's natural graph splits lazy dependencies into the
      // lazy route/dialog chunks that actually import them.
      manualChunks: id => {
        return getLocaleChunk(id);
      },
    },
  },
};
