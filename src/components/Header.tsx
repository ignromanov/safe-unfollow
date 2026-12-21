import { lazy, Suspense, useRef, useState } from 'react';
import { AppState } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { useIsClient } from '@/hooks/useIsClient';
import { isStaleChunkReloadPending } from '@/lib/stale-chunk-recovery';
import { LayoutDashboard, Moon, Sun, SunMoon, Trash2, Upload } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslation } from 'react-i18next';

import { ErrorBoundary } from './ErrorBoundary';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ProHeaderButton } from './pro/ProHeaderButton';
import { Logo } from './Logo';
import { PrefixedLink } from './PrefixedLink';

// Lazy-loaded so @radix-ui/react-dialog (~72 KB) stays out of the initial entry bundle.
const ClearDataDialog = lazy(() =>
  import('./ClearDataDialog').then(module => ({ default: module.ClearDataDialog }))
);

interface HeaderProps {
  hasData?: boolean;
  /** Resolves whether the data was deleted; false keeps the dialog open with an error. */
  onClear?: () => Promise<boolean>;
  activeScreen?: AppState;
}

/*
 * One recipe for every control in the bar (design system: Header), so they line up:
 * a 44px target on touch, 36px tall from md where the pointer is fine, 20px icons,
 * `radius-xl`, `accent` on hover, `muted-foreground` at rest (zinc-500 measured
 * 3.5:1 on the dark card). Labels appear from lg: at md the wordmark and five
 * labelled controls overran each other (measured at 768px).
 */
const CONTROL =
  'flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors md:min-h-9';
const QUIET = 'text-muted-foreground hover:bg-accent hover:text-foreground';
// The active screen is a primary fill; no shadow: the system keeps shadows for overlays.
const ACTIVE = 'bg-primary text-primary-foreground';
// On /upload the upload link leads nowhere new: an outline says "you are here" without a third
// filled button beside the page's own upload control.
const CURRENT = 'text-primary-strong ring-1 ring-inset ring-primary';
const LABEL = 'hidden lg:inline';

const THEME_ICON = { system: SunMoon, light: Sun, dark: Moon } as const;
type ThemeName = keyof typeof THEME_ICON;
const NEXT_THEME: Record<ThemeName, ThemeName> = { system: 'light', light: 'dark', dark: 'system' };

export function Header({ hasData = false, onClear, activeScreen = AppState.HERO }: HeaderProps) {
  const { t } = useTranslation('common');
  const { theme, setTheme } = useTheme();
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearPending, setClearPending] = useState(false);
  const [clearFailed, setClearFailed] = useState(false);
  // Keys the boundary per press: React keeps a rejected lazy() rejected, so each press
  // needs a fresh boundary to say so again.
  const [clearDialogKey, setClearDialogKey] = useState(0);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);

  // Prevent hydration mismatch - theme is unknown on server
  const mounted = useIsClient();
  // The button names and shows the theme in force; it used to show the next one
  // for light and dark but the current one for system, so in dark it said "Light
  // Mode" while a press went to system.
  const current: ThemeName = mounted && (theme === 'light' || theme === 'dark') ? theme : 'system';
  const ThemeIcon = THEME_ICON[current];

  const handleThemeToggle = () => {
    const nextTheme = NEXT_THEME[current];
    setTheme(nextTheme);
    analytics.themeToggle(nextTheme);
  };

  // The dialog closes only once the data is gone. A delete that failed says so here,
  // where the reader asked for it, and promises no automatic retry: offline it would fail
  // the same way (velum-cdpo, decision 2026-12-01).
  const handleClear = async () => {
    analytics.clearData();
    setClearPending(true);
    const deleted = (await onClear?.()) ?? true;
    setClearPending(false);
    if (!deleted) {
      setClearFailed(true);
      return;
    }
    setClearDialogOpen(false);
  };

  return (
    <header className="sticky top-0 z-[80] w-full border-b border-border bg-card md:bg-card/80 md:backdrop-blur-md">
      <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between gap-2">
        {/* Logo */}
        <PrefixedLink
          to="/"
          className="flex min-h-11 min-w-11 shrink-0 items-center gap-3 cursor-pointer group"
          aria-label={t('header.logoAria')}
        >
          <Logo
            size={40}
            className="w-9 h-9 md:w-10 md:h-10 shadow-lg group-hover:scale-110 group-hover:rotate-6 transition-all"
          />
          <span className="font-display font-extrabold text-xl md:text-2xl tracking-tight hidden sm:block">
            SafeUnfollow<span className="text-primary-strong">.app</span>
          </span>
        </PrefixedLink>

        {/* Actions. Below 375px six 44px targets and the Pro chip leave no room for
            gaps, so the gaps go there instead of a target. */}
        <div className="flex items-center gap-1 max-[374px]:gap-0 lg:gap-2">
          {hasData ? (
            <>
              <PrefixedLink
                to="/results"
                className={`${CONTROL} ${activeScreen === AppState.RESULTS ? ACTIVE : QUIET}`}
                aria-label={t('buttons.viewResults')}
              >
                <LayoutDashboard size={20} aria-hidden="true" />
                <span className={LABEL}>{t('buttons.viewResults')}</span>
              </PrefixedLink>
              <button
                ref={deleteButtonRef}
                type="button"
                onClick={() => {
                  setClearFailed(false);
                  setClearDialogKey(key => key + 1);
                  setClearDialogOpen(true);
                }}
                className={`${CONTROL} text-destructive-text hover:bg-destructive/10`}
                title={t('header.deleteData')}
                aria-label={t('header.deleteData')}
              >
                <Trash2 size={20} aria-hidden="true" />
                <span className={LABEL}>{t('buttons.delete')}</span>
              </button>
              {clearDialogOpen && (
                <ErrorBoundary key={clearDialogKey} fallback={<ClearDataUnavailable />}>
                  <Suspense fallback={null}>
                    <ClearDataDialog
                      open={clearDialogOpen}
                      onOpenChange={setClearDialogOpen}
                      clearPending={clearPending}
                      clearFailed={clearFailed}
                      onConfirm={() => void handleClear()}
                      returnFocusTo={deleteButtonRef}
                    />
                  </Suspense>
                </ErrorBoundary>
              )}
            </>
          ) : (
            <PrefixedLink
              to="/upload"
              className={`${CONTROL} ${activeScreen === AppState.UPLOAD ? CURRENT : QUIET}`}
              aria-current={activeScreen === AppState.UPLOAD ? 'page' : undefined}
              aria-label={t('buttons.uploadFile')}
            >
              <Upload size={20} aria-hidden="true" />
              <span className={LABEL}>{t('buttons.uploadFile')}</span>
            </PrefixedLink>
          )}

          {/* Divider: what you do with your data | Pro and the page's settings. */}
          <div className="mx-1 h-6 w-px shrink-0 bg-border max-[374px]:mx-0 md:h-8" />

          {/* v1.8 · 06: Pro, on every page */}
          <ProHeaderButton />

          <LanguageSwitcher />

          <button
            type="button"
            onClick={handleThemeToggle}
            className={`${CONTROL} ${QUIET}`}
            title={t(`theme.${current}`)}
            aria-label={t(`theme.${current}`)}
          >
            <ThemeIcon size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

/**
 * The delete dialog's chunk did not load (offline, or a deploy removed it). Nothing was
 * deleted, and the reader is told so where they asked, instead of the whole page falling
 * to the route error screen. Silent while the stale-chunk reload is already on its way.
 */
function ClearDataUnavailable() {
  const { t } = useTranslation('common');
  if (isStaleChunkReloadPending()) return null;
  return (
    <p
      role="alert"
      className="pro-toast fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[90] mx-auto max-w-sm rounded-2xl bg-foreground px-4 py-3 text-center text-sm text-background shadow-lg"
    >
      {t('header.clearDataFailed')}
    </p>
  );
}
