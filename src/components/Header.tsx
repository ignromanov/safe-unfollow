import { useEffect, useId, useRef, useState } from 'react';
import { AppState } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { useIsClient } from '@/hooks/useIsClient';
import { LayoutDashboard, Moon, Sun, SunMoon, Trash2, Upload } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from './LanguageSwitcher';
import { Logo } from './Logo';
import { PrefixedLink } from './PrefixedLink';

interface HeaderProps {
  hasData?: boolean;
  /** Resolves whether the data was deleted; false keeps the dialog open with an error. */
  onClear?: () => Promise<boolean>;
  activeScreen?: AppState;
}

export function Header({ hasData = false, onClear, activeScreen = AppState.HERO }: HeaderProps) {
  const { t } = useTranslation('common');
  const { theme, setTheme } = useTheme();
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearPending, setClearPending] = useState(false);
  const [clearFailed, setClearFailed] = useState(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  // Prevent hydration mismatch - theme is unknown on server
  const mounted = useIsClient();

  useEffect(() => {
    if (!clearDialogOpen) return;
    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setClearDialogOpen(false);
        deleteTriggerRef.current?.focus();
        return;
      }
      // aria-modal promises a modal: wrap Tab at the dialog's edges so focus never
      // reaches the page behind the overlay.
      if (event.key !== 'Tab') return;
      const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button');
      const first = buttons?.[0];
      const last = buttons?.[buttons.length - 1];
      if (!first || !last) return;
      const edge = event.shiftKey ? first : last;
      if (document.activeElement === edge || !dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [clearDialogOpen]);

  const handleThemeToggle = () => {
    // Cycle: system → light → dark → system
    const nextTheme = theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system';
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
      <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between">
        {/* Logo */}
        <PrefixedLink
          to="/"
          className="flex items-center gap-3 cursor-pointer group"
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

        {/* Actions */}
        <div className="flex items-center gap-2 md:gap-4">
          {hasData ? (
            <div className="flex items-center gap-2">
              <PrefixedLink
                to="/results"
                className={`cursor-pointer flex items-center gap-2 px-3 py-3 md:px-4 md:py-2 rounded-xl text-xs md:text-sm font-bold transition-all ${
                  activeScreen === AppState.RESULTS
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : 'text-zinc-500 hover:bg-[oklch(0.5_0_0_/_0.05)]'
                }`}
                aria-label={t('buttons.viewResults')}
              >
                <LayoutDashboard size={18} />
                <span className="hidden md:inline">{t('buttons.viewResults')}</span>
              </PrefixedLink>
              <button
                ref={deleteTriggerRef}
                type="button"
                onClick={() => {
                  setClearFailed(false);
                  setClearDialogOpen(true);
                }}
                className="cursor-pointer flex items-center gap-2 px-3 py-3 md:px-4 md:py-2 rounded-xl text-xs md:text-sm font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all"
                title={t('header.deleteData')}
                aria-label={t('header.deleteData')}
              >
                <Trash2 size={18} />
                <span className="hidden md:inline">{t('buttons.delete')}</span>
              </button>
              {clearDialogOpen && (
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
                  onClick={event => {
                    if (event.target === event.currentTarget) {
                      setClearDialogOpen(false);
                      deleteTriggerRef.current?.focus();
                    }
                  }}
                >
                  <div
                    ref={dialogRef}
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby={titleId}
                    aria-describedby={descId}
                    className="grid w-full max-w-lg gap-4 rounded-lg border border-border bg-background p-6 shadow-lg"
                  >
                    <div className="flex flex-col gap-2 text-center sm:text-start">
                      <div className="mx-auto w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center mb-2">
                        <Trash2 size={28} className="text-rose-500" />
                      </div>
                      <h2 id={titleId} className="text-lg font-semibold">
                        {t('header.clearDataTitle')}
                      </h2>
                      <p id={descId} className="text-sm text-muted-foreground">
                        {t('header.clearDataDescription')}
                      </p>
                    </div>
                    {clearFailed && (
                      <p role="alert" className="text-sm font-medium text-destructive">
                        {t('header.clearDataFailed')}
                      </p>
                    )}
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                      <button
                        ref={cancelButtonRef}
                        type="button"
                        onClick={() => {
                          setClearDialogOpen(false);
                          deleteTriggerRef.current?.focus();
                        }}
                        className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground transition-colors"
                      >
                        {t('buttons.cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClear()}
                        disabled={clearPending}
                        aria-busy={clearPending}
                        className="inline-flex h-9 items-center justify-center rounded-md bg-rose-500 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-rose-600 transition-colors"
                      >
                        {t('buttons.clearData')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <PrefixedLink
              to="/upload"
              className={`cursor-pointer flex items-center gap-2 px-3 py-3 md:px-4 md:py-2 rounded-xl text-xs md:text-sm font-bold transition-all ${
                activeScreen === AppState.UPLOAD
                  ? 'bg-primary text-primary-foreground shadow-md'
                  : 'text-zinc-500 hover:bg-[oklch(0.5_0_0_/_0.05)]'
              }`}
              aria-label={t('buttons.uploadFile')}
            >
              <Upload size={18} />
              <span className="hidden md:inline">{t('buttons.uploadFile')}</span>
            </PrefixedLink>
          )}

          {/* Divider */}
          <div className="w-[1px] h-6 md:h-8 bg-border" />

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Theme Toggle */}
          {/* HYDRATION FIX: Always render the same icon (SunMoon) during SSR and initial mount.
              After mount, we can show the correct icon based on theme.
              This avoids structural mismatch (div vs svg). */}
          <button
            onClick={handleThemeToggle}
            className="cursor-pointer flex items-center justify-center p-3 md:px-3 md:py-2 rounded-2xl hover:bg-[oklch(0.5_0_0_/_0.05)] transition-colors text-zinc-500"
            title={
              mounted
                ? theme === 'system'
                  ? t('theme.system')
                  : theme === 'light'
                    ? t('theme.dark')
                    : t('theme.light')
                : t('theme.system')
            }
            aria-label={
              mounted
                ? theme === 'system'
                  ? t('theme.system')
                  : theme === 'light'
                    ? t('theme.dark')
                    : t('theme.light')
                : t('theme.system')
            }
          >
            {!mounted || theme === 'system' ? (
              <SunMoon size={20} />
            ) : theme === 'light' ? (
              <Moon size={20} />
            ) : (
              <Sun size={20} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
