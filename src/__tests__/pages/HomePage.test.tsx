import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Component as HomePage } from '@/pages/HomePage';
import { useAppStore } from '@/lib/store';
import type { FileMetadata } from '@/core/types';

// Wraps (not replaces) the real useHasResults so its SSR-safe behavior stays
// real while call count stays observable — hasResults must be sourced from
// this shared hook, not recomputed locally from useInstagramData.
vi.mock('@/hooks/useHasResults', async importOriginal => {
  const actual = await importOriginal<typeof import('@/hooks/useHasResults')>();
  return { ...actual, useHasResults: vi.fn(actual.useHasResults) };
});

const FILE: FileMetadata = {
  name: 'test.zip',
  size: 1,
  uploadDate: new Date('2026-01-01'),
  fileHash: 'abc123',
  accountCount: 100,
};

// Mock child components
vi.mock('@/components/Hero', () => ({
  Hero: ({ hasData }: { hasData?: boolean }) => (
    <div data-testid="hero">
      <span data-testid="has-data">{String(hasData)}</span>
    </div>
  ),
}));

vi.mock('@/components/HowToSection', () => ({
  HowToSection: () => <div data-testid="how-to-section" />,
}));

vi.mock('@/components/FAQSection', () => ({
  FAQSection: () => <div data-testid="faq-section">FAQ Section</div>,
}));

// Rendered unconditionally, unlike the real AdSlot, which returns null unless
// both VITE_ADSENSE_CLIENT and its slot id are set. The landing page's no-ads
// guard must fail when a unit comes back, not when someone forgets to stub an
// env var — so the mock ignores configuration entirely.
vi.mock('@/components/ads/AdSlot', () => ({
  AdSlot: ({ name }: { name: string }) => <div data-ad-name={name} />,
}));

vi.mock('@/components/FooterCTA', () => ({
  FooterCTA: () => <div data-testid="footer-cta" />,
}));

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // hasResults (Hero's hasData) is sourced from useAppStore via useHasResults,
    // not from useInstagramData — reset the real store directly.
    useAppStore.setState({ uploadStatus: 'idle', fileMetadata: null });
  });

  describe('rendering', () => {
    it('should render without crashing', () => {
      render(<HomePage />);

      expect(screen.getByTestId('hero')).toBeInTheDocument();
    });

    it('should render all main sections', () => {
      render(<HomePage />);

      expect(screen.getByTestId('hero')).toBeInTheDocument();
      expect(screen.getByTestId('how-to-section')).toBeInTheDocument();
      expect(screen.getByTestId('faq-section')).toBeInTheDocument();
      expect(screen.getByTestId('footer-cta')).toBeInTheDocument();
    });

    it('should pass hasData as false when no upload data', () => {
      render(<HomePage />);

      expect(screen.getByTestId('has-data')).toHaveTextContent('false');
    });

    it('should pass hasData as true when upload is successful', () => {
      useAppStore.setState({ uploadStatus: 'success', fileMetadata: FILE });

      render(<HomePage />);

      expect(screen.getByTestId('has-data')).toHaveTextContent('true');
    });
  });

  describe('hydration parity', () => {
    it('sources hasData from the shared useHasResults hook, not a page-local computation', async () => {
      // The regression this guards against: HomePage used to derive hasResults
      // itself from useInstagramData(), independently of Layout's useHasResults.
      // That duplication is what let the two fall out of sync — Layout gates on
      // hydration, HomePage did not. Asserting the shared hook is actually
      // invoked (not just that some boolean happens to match) is what catches
      // a page-local computation creeping back in.
      const { useHasResults } = await import('@/hooks/useHasResults');

      render(<HomePage />);

      expect(useHasResults).toHaveBeenCalled();
    });

    it('renders the no-data CTA set when the store already has data but the hook has not updated yet', () => {
      // renderToString always invokes useSyncExternalStore's getServerSnapshot,
      // which is exactly what happens on a returning visitor's first render:
      // zustand's persist middleware rehydrates the store synchronously from
      // localStorage before hydration runs, so the store already says "success"
      // while the prerendered HTML was built with no data. HomePage must defer
      // to useHasResults (which forces false here) instead of computing
      // hasResults itself, or this disagrees with the prerendered HTML and
      // React throws #423/#425, discarding the prerendered DOM.
      useAppStore.setState({ uploadStatus: 'success', fileMetadata: FILE });

      const html = renderToString(<HomePage />);

      expect(html).toContain('has-data">false');
    });
  });

  describe('guide prefetch', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('prefetches the module UploadPage lazy-loads', () => {
      // The prefetch above and UploadPage's `lazy()` are two dynamic imports in
      // two files that must name the same module, and nothing else checks it:
      // the assertions below pin the SCHEDULING (requestIdleCallback, 3000ms
      // timeout) and never the module. Move GuideDialog, update one file, and
      // this page warms a chunk the CTA does not need — no error and no failing
      // test, just the latency the prefetch exists to remove, on a path that
      // only a build can show you.
      //
      // Read from source rather than from the imports: a dynamic import inside
      // an effect is a string in a file until something runs it, and running it
      // here would resolve BOTH through the same test-time module graph and
      // prove nothing about the two chunks Rollup emits.
      const specifiers = (file: string) => {
        const source = readFileSync(resolve(process.cwd(), file), 'utf-8');
        return [...source.matchAll(/import\(\s*'([^']+)'\s*\)/g)].map(match => match[1]);
      };

      const home = specifiers('src/pages/HomePage.tsx');
      // UploadPage's other dynamic imports, which it warms itself: the results skeleton for the
      // upload hand-off and the question that follows a trip to Instagram.
      const NOT_THE_GUIDE = ['@/components/ResultsSkeleton', '@/components/upload/RequestQuestion'];
      const upload = specifiers('src/pages/UploadPage.tsx').filter(s => !NOT_THE_GUIDE.includes(s));

      // Exactly one each, so "equal" cannot be satisfied by two lists that
      // happen to share a member. A second dynamic import in either file is a
      // legitimate change that this test then needs to be taught about.
      expect(home, 'src/pages/HomePage.tsx should hold exactly one dynamic import').toHaveLength(1);
      expect(
        upload,
        'src/pages/UploadPage.tsx should hold exactly one dynamic import'
      ).toHaveLength(1);

      expect(
        home[0],
        `src/pages/HomePage.tsx prefetches '${home[0]}' while src/pages/UploadPage.tsx ` +
          `lazy-loads '${upload[0]}'. Both files must name the same module or the ` +
          'prefetch warms a chunk the upload page never asks for.'
      ).toBe(upload[0]);
    });

    // This prefetched WizardPage until GH#102 removed that page. The scheduling
    // is unchanged; only the module moved, to the one chunk on the CTA's path
    // that is still lazy (GuideDialog, inside UploadPage).
    it('schedules a guide prefetch via requestIdleCallback when available', () => {
      const requestIdleCallbackSpy = vi.fn(() => 1);
      const cancelIdleCallbackSpy = vi.fn();
      vi.stubGlobal('requestIdleCallback', requestIdleCallbackSpy);
      vi.stubGlobal('cancelIdleCallback', cancelIdleCallbackSpy);

      const { unmount } = render(<HomePage />);

      expect(requestIdleCallbackSpy).toHaveBeenCalledWith(expect.any(Function), {
        timeout: 3000,
      });

      unmount();

      expect(cancelIdleCallbackSpy).toHaveBeenCalledWith(1);
    });

    it('falls back to a 2s timeout when requestIdleCallback is unavailable', () => {
      // jsdom has no requestIdleCallback by default, so this exercises the
      // real fallback branch rather than a simulated one.
      vi.useFakeTimers();
      const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
      const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout');

      const { unmount } = render(<HomePage />);

      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 2000);

      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalled();
    });
  });

  describe('ad placements', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    // One low unit between the hero and the HowTo section, run as a test by the operator
    // from 2026-12-03. It is also the ignition: once it nears the viewport, adsbygoogle.js
    // loads and Google's Auto ads may serve on the landing page too. That is why the page
    // carried no unit from 2026-08-31 to 2026-12-03
    // (.conclave/.claude/analytics/2026-08-31-adsense-ignition-and-the-vignette-date.md).
    // Sizing and the revert reads: .conclave/.claude/analytics/2026-12-03-homepage-views-and-ad-sizing.md
    //
    // Asserting the count, not just the name, keeps a second unit (the deleted
    // `home_footer` multiplex, say) from reappearing here unnoticed. AdSlot is mocked
    // above and ignores configuration; HomeAdSlot's own env gate is what the stubs open.
    it('mounts exactly one AdSlot, "home", between the hero and the HowTo section', async () => {
      vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
      vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '555');

      const { container } = render(<HomePage />);

      // The unit's code is fetched after hydration (HomeAdSlot), so it arrives a tick later.
      const units = await waitFor(() => {
        const found = container.querySelectorAll('[data-ad-name]');
        expect(found).toHaveLength(1);
        return found;
      });
      expect(units[0].getAttribute('data-ad-name')).toBe('home');

      const hero = screen.getByTestId('hero');
      const howTo = screen.getByTestId('how-to-section');
      expect(
        hero.compareDocumentPosition(units[0]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(
        units[0].compareDocumentPosition(howTo) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it('mounts no unit while the home slot is unconfigured', () => {
      vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
      vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '');

      const { container } = render(<HomePage />);

      expect(container.querySelectorAll('[data-ad-name]')).toHaveLength(0);
    });
  });

  describe('sections layout', () => {
    it('renders below-the-fold sections directly without redundant fade-in wrappers', () => {
      const { container } = render(<HomePage />);

      expect(container.querySelector('.animate-in.fade-in')).not.toBeInTheDocument();
      expect(screen.getByTestId('how-to-section')).toBeInTheDocument();
      expect(screen.getByTestId('faq-section')).toBeInTheDocument();
      expect(screen.getByTestId('footer-cta')).toBeInTheDocument();
    });
  });
});
