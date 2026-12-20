import i18n from 'i18next';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';

import { BreadcrumbSchema } from '@/components/BreadcrumbSchema';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LicenseDialogMount } from '@/components/export/LicenseDialogMount';
import { LocaleHint } from '@/components/LocaleHint';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { ProLapsedBannerMount } from '@/components/pro/ProLapsedBannerMount';
import { ProSheetMount } from '@/components/pro/ProSheetMount';
import { OrganizationSchema } from '@/components/OrganizationSchema';
import { ThemeProvider } from '@/components/theme-provider';
import { useEventQueueFlush } from '@/hooks/useEventQueueFlush';
import { useHasResults } from '@/hooks/useHasResults';
import { useDataManagement } from '@/hooks/useDataManagement';
import { useLanguageFromPath } from '@/hooks/useLanguageFromPath';
import { useLanguageRedirect } from '@/hooks/useLanguageRedirect';
import { useLayoutAnalytics } from '@/hooks/useLayoutAnalytics';
import { useLayoutNavigation } from '@/hooks/useLayoutNavigation';
import { useLayoutState } from '@/hooks/useLayoutState';
import { forgetRequest } from '@/lib/export-request';
import { scheduleProRevalidation } from '@/lib/export/schedule-pro-validation';
import { setProChecking } from '@/lib/pro/pro-motion';
import {
  clearPendingLicenseKey,
  consumeLicenseParam,
  getStoredLicense,
  isExportFeatureEnabled,
} from '@/lib/export/unlock';
import { RTL_LANGUAGES, type SupportedLanguage } from '@/locales';

// Use useLayoutEffect on client to sync language BEFORE paint,
// preventing a flash of wrong language. Falls back to useEffect during SSG.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface LayoutProps {
  lang?: SupportedLanguage;
}

/**
 * Root layout component for all pages.
 * Composes extracted hooks for navigation, analytics, and state management.
 *
 * Handles:
 * - Theme provider wrapper
 * - Header and Footer
 * - Language sync from URL path
 * - Structured data (SEO)
 */
export function Layout({ lang }: LayoutProps) {
  const { handleClearData } = useDataManagement();

  // Extracted hooks
  const { pathname, activeScreen, handleClear } = useLayoutNavigation();
  useLayoutState(pathname);

  // Analytics (UTM capture, page view, PWA install)
  useLayoutAnalytics();
  useEventQueueFlush();

  const [capturedLicenseKey, setCapturedLicenseKey] = useState<string | null>(null);
  const [isLicenseDialogOpen, setIsLicenseDialogOpen] = useState(false);
  // Survives re-runs of the effect against the same mounted component; a real
  // remount gets a fresh one, which is what the recovery path below needs.
  const hasConsumedLicenseParam = useRef(false);

  // Read once, after the tree is committed — NOT during render, which is the
  // distinction the whole redirect depends on.
  //
  // `consumeLicenseParam` strips the param with history.replaceState, so it is
  // a side effect, and a render may be thrown away. `/results` is prerendered
  // and therefore hydrated: on 2026-08-21 a real test purchase returned to
  // /results?license_key=..., the client's first render mounted a dialog the
  // server HTML did not have (React #418), React discarded that render and
  // client-rendered the whole root (#423) — and the discarded render had
  // already eaten the param. The second one found an empty URL and the buyer's
  // export stayed locked. The file predicted this failure for StrictMode and
  // called it hypothetical; hydration recovery is the same double invocation.
  //
  // A commit-phase read cannot lose that way: the render React throws away
  // never commits, so this never ran, and the param is still in the URL for
  // the render that does commit.
  //
  // The URL is not stripped here. No effect can be early enough: Umami's vendor
  // tracker is a script outside React, injected by `loadUmami()` before
  // hydration and async once inserted, so it can record `location.href` before
  // any commit — and did, on two real checkout returns (GH#312). `main.tsx`
  // strips before the router exists and before `loadUmami()`, and holds the key
  // in memory; this reads it from there. Ordering against useLayoutAnalytics'
  // passive effect therefore no longer matters, and the read is layout-phase
  // only so the dialog opens before paint.
  useIsomorphicLayoutEffect(() => {
    if (hasConsumedLicenseParam.current) return;
    hasConsumedLicenseParam.current = true;

    // Consumed even when the feature flag is off, so a key never outlives the
    // first commit, in memory or — without the bootstrap — in the address bar.
    // Only the dialog is gated on the flag.
    const key = consumeLicenseParam();
    if (!isExportFeatureEnabled() || key === null) return;

    setCapturedLicenseKey(key);

    // An empty or whitespace-only `?license_key=` (e.g. a truncated link) is not
    // a key at all — opening the manual-entry form for it would show a
    // license prompt to someone who never bought anything.
    const trimmed = key.trim();
    if (trimmed.length === 0) return setProChecking(false);

    // If this device already holds this exact key, opening the dialog only
    // for LicenseDialog's own guard to close it immediately flashes a modal
    // with no confirmation (plausibly read as another failure) and loads the
    // lazy chunk for nothing. Decide not to open at all instead — the guard
    // inside LicenseDialog stays as the correct last line of defence for
    // every other caller.
    // The chip loop main.tsx started for a held key ends here, since no dialog
    // will, and so does the copy a reload would read (F4).
    if (getStoredLicense()?.key === trimmed) {
      clearPendingLicenseKey();
      return setProChecking(false);
    }

    setIsLicenseDialogOpen(true);
  }, []);

  // Daily license validation on every page (v1.8 · 03 ключ Pro): an expired pass
  // must stop being Pro on / and /upload too, not only where the export mounts.
  // Passive: nothing here needs to happen before paint.
  useEffect(() => {
    scheduleProRevalidation();
  }, []);

  // SSG: Switch language synchronously BEFORE rendering
  // This works because during SSG all language resources are preloaded
  // On client, this is a no-op since language is already set from URL
  const targetLang = lang ?? 'en';
  if (i18n.language !== targetLang && i18n.hasResourceBundle(targetLang, 'common')) {
    i18n.changeLanguage(targetLang);
  }

  // Client-side: ensure language is synced before paint on navigation
  useIsomorphicLayoutEffect(() => {
    if (i18n.language !== targetLang && i18n.hasResourceBundle(targetLang, 'common')) {
      i18n.changeLanguage(targetLang);
    }
  }, [targetLang]);

  // Sync language from URL path (e.g., /es/upload -> Spanish)
  useLanguageFromPath(lang);

  // Redirect from language-less paths to user's preferred language
  useLanguageRedirect();

  // Determine text direction for RTL languages (Arabic, etc.)
  const isRTL = lang ? RTL_LANGUAGES.includes(lang) : false;

  const hasResults = useHasResults();

  // Here and not in handleClearData: cancelling an upload runs that too, and it must keep the
  // request. First, so the record goes even when IndexedDB refuses the delete.
  const clearEverything = () => {
    forgetRequest();
    return handleClear(handleClearData);
  };

  return (
    <ErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <div
          dir={isRTL ? 'rtl' : 'ltr'}
          className="min-h-dvh bg-background flex flex-col"
          suppressHydrationWarning
        >
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:start-4 focus:z-[90] focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
          >
            Skip to main content
          </a>

          <Header hasData={hasResults} activeScreen={activeScreen} onClear={clearEverything} />

          <ProLapsedBannerMount />

          <main id="main-content" className="flex-1 container mx-auto px-4">
            <Outlet />
          </main>

          <Footer />

          <LocaleHint lang={lang ?? 'en'} />

          {/* Structured data for SEO */}
          <BreadcrumbSchema />
          <OrganizationSchema />

          <ProSheetMount />

          {capturedLicenseKey !== null && isLicenseDialogOpen ? (
            <LicenseDialogMount
              licenseKey={capturedLicenseKey}
              open={isLicenseDialogOpen}
              onOpenChange={setIsLicenseDialogOpen}
            />
          ) : null}
        </div>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default Layout;
