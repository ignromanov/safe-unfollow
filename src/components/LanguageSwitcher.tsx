import { useEffect, useId, useRef, useState } from 'react';
import { Check, Globe, ChevronDown } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { persistLanguageSync } from '@/lib/store';
import { SUPPORTED_LANGUAGES, LANGUAGE_NAMES, type SupportedLanguage } from '@/locales';
import { isEnglishOnlyPath } from '@/config/english-only-paths';
import { detectLanguageFromPathname } from '@/config/languages';
import { analytics } from '@/lib/analytics';
import { useTranslation } from 'react-i18next';

/**
 * Get current path without currentLanguage prefix
 */
function getPathWithoutLang(pathname: string): string {
  const langPrefixes = SUPPORTED_LANGUAGES.filter(l => l !== 'en').map(l => `/${l}`);

  for (const prefix of langPrefixes) {
    if (pathname === prefix) {
      return '/';
    }
    if (pathname.startsWith(`${prefix}/`)) {
      return pathname.slice(prefix.length);
    }
  }

  return pathname;
}

export function LanguageSwitcher() {
  const { t } = useTranslation('common');
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  // Get currentLanguage from URL synchronously (source of truth)
  const currentLanguage = detectLanguageFromPathname(location.pathname);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleLanguageChange = (lang: SupportedLanguage) => {
    setOpen(false);
    analytics.languageChange(lang);

    // Persist language SYNCHRONOUSLY before navigation.
    // DO NOT call setLanguage() here — it triggers Zustand persist which
    // asynchronously overwrites our sync write with the OLD value.
    // The store will be synced by useLanguageRedirect after page reload.
    persistLanguageSync(lang);

    // Full page reload to get correct SSG HTML for new language
    const basePath = getPathWithoutLang(location.pathname);
    // An English-only page has no copy in `lang`, so the choice opens that language's home page,
    // where the locale hint sends the same reader (lib/locale-hint.ts).
    const localizedPath = basePath === '/' || isEnglishOnlyPath(basePath) ? '' : basePath;
    const newPath = lang === 'en' ? basePath : `/${lang}${localizedPath}`;

    window.location.href = newPath || '/';
  };

  const focusItem = (index: number) => {
    const count = SUPPORTED_LANGUAGES.length;
    const normalized = ((index % count) + count) % count;
    itemRefs.current[normalized]?.focus();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const targetIndex = event.key === 'ArrowDown' ? 0 : SUPPORTED_LANGUAGES.length - 1;
      requestAnimationFrame(() => focusItem(targetIndex));
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = itemRefs.current.findIndex(el => el === document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusItem(currentIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusItem(currentIndex <= 0 ? SUPPORTED_LANGUAGES.length - 1 : currentIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusItem(SUPPORTED_LANGUAGES.length - 1);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(prev => !prev)}
        onKeyDown={handleTriggerKeyDown}
        // The header's control recipe (Header.tsx CONTROL + QUIET), kept in step by hand.
        className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:min-h-9"
        aria-label={t('language.changeLanguage')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
      >
        <Globe size={20} aria-hidden="true" />
        <span className="hidden md:inline text-xs font-bold uppercase">{currentLanguage}</span>
        <ChevronDown size={14} aria-hidden="true" className="hidden md:block" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('language.changeLanguage')}
          onKeyDown={handleMenuKeyDown}
          className="absolute end-0 top-full mt-1 z-[100] min-w-[160px] overflow-hidden rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
        >
          {SUPPORTED_LANGUAGES.map((lang, index) => {
            const isSelected = currentLanguage === lang;
            return (
              <button
                key={lang}
                ref={el => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => handleLanguageChange(lang)}
                className={`relative flex min-h-11 md:min-h-9 w-full cursor-pointer items-center rounded-xl px-2.5 py-2.5 md:py-1.5 text-sm select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus:bg-accent focus:text-accent-foreground ${
                  isSelected ? 'bg-primary/10 text-primary-strong font-bold' : ''
                }`}
              >
                <span className="uppercase text-xs font-bold w-6 text-start">{lang}</span>
                <span className="ms-2 grow text-start">{LANGUAGE_NAMES[lang]}</span>
                {isSelected && <Check size={14} aria-hidden="true" className="ms-2 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
