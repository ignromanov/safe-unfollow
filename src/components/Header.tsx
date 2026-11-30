import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { AppState } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { useIsClient } from '@/hooks/useIsClient';
import { LayoutDashboard, Moon, Sun, SunMoon, Trash2, Upload } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from './LanguageSwitcher';
import { ProHeaderButton } from './pro/ProHeaderButton';
import { Logo } from './Logo';
import { PrefixedLink } from './PrefixedLink';

interface HeaderProps {
  hasData?: boolean;
  onClear?: () => void;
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
const LABEL = 'hidden lg:inline';

const THEME_ICON = { system: SunMoon, light: Sun, dark: Moon } as const;
type ThemeName = keyof typeof THEME_ICON;
const NEXT_THEME: Record<ThemeName, ThemeName> = { system: 'light', light: 'dark', dark: 'system' };

export function Header({ hasData = false, onClear, activeScreen = AppState.HERO }: HeaderProps) {
  const { t } = useTranslation('common');
  const { theme, setTheme } = useTheme();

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

  const handleClear = () => {
    analytics.clearData();
    onClear?.();
  };

  return (
    <header className="sticky top-0 z-[80] w-full border-b border-border bg-card md:bg-card/80 md:backdrop-blur-md">
      <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between gap-2">
        {/* Logo */}
        <PrefixedLink
          to="/"
          className="flex shrink-0 items-center gap-3 cursor-pointer group"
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
                <LayoutDashboard size={20} />
                <span className={LABEL}>{t('buttons.viewResults')}</span>
              </PrefixedLink>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button
                    className={`${CONTROL} text-destructive-text hover:bg-destructive/10`}
                    title={t('header.deleteData')}
                    aria-label={t('header.deleteData')}
                  >
                    <Trash2 size={20} />
                    <span className={LABEL}>{t('buttons.delete')}</span>
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <div className="mx-auto w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-2">
                      <Trash2 size={28} className="text-destructive-text" />
                    </div>
                    <AlertDialogTitle>{t('header.clearDataTitle')}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('header.clearDataDescription')}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('buttons.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleClear}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t('buttons.clearData')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : (
            <PrefixedLink
              to="/upload"
              className={`${CONTROL} ${activeScreen === AppState.UPLOAD ? ACTIVE : QUIET}`}
              aria-label={t('buttons.uploadFile')}
            >
              <Upload size={20} />
              <span className={LABEL}>{t('buttons.uploadFile')}</span>
            </PrefixedLink>
          )}

          {/* Divider: what you do with your data | Pro and the page's settings. */}
          <div className="mx-1 h-6 w-px shrink-0 bg-border max-[374px]:mx-0 md:h-8" />

          {/* v1.8 · 06: Pro, on every page */}
          <ProHeaderButton />

          <LanguageSwitcher />

          <button
            onClick={handleThemeToggle}
            className={`${CONTROL} ${QUIET}`}
            title={t(`theme.${current}`)}
            aria-label={t(`theme.${current}`)}
          >
            <ThemeIcon size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
