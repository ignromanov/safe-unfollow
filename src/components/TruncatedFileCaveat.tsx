import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RelationshipSkew } from '@/core/types';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';
import { CaveatAlert } from './CaveatAlert';
import { PrefixedLink } from './PrefixedLink';

/**
 * Says out loud that the answer may be wrong, because one of the two required
 * files arrived short: a title and one line, with the reason behind a press.
 *
 * Meta's export dialog offers a date range, and choosing one filters
 * `followers_*.json` by entry timestamp while leaving `following.json` whole.
 * Measured on a real export: `notFollowingBack` 95 -> 294 and mutuals 298 -> 99,
 * with no warning anywhere.
 *
 * The counts are still shown. They are the best answer available from what
 * Instagram actually handed over, and blanking them would read as "you have no
 * mutuals" — a different wrong answer, delivered with the same confidence.
 *
 * **No dates, deliberately.** The natural phrasing names both files' starting
 * months, and this codebase has no localized date rendering at all — no
 * `Intl.DateTimeFormat`, no formatter, nothing but `{{count, number}}` — so
 * ten locales would each need machinery invented for one banner. The copy
 * carries no interpolation at all as a result, which also keeps it clear of
 * the CLDR plural categories that `mockI18n` cannot reproduce.
 *
 * **No diagnosis either.** A genuinely late-blooming account produces the same
 * shape, so the text states what was observed and names the one action that
 * settles it, rather than telling the reader what Instagram did.
 *
 * Self-guarding on the verdict rather than being conditioned by its caller, so
 * that "is there anything to say" and "what to say" stay in one place —
 * callers render it unconditionally. `context` only picks the short line:
 * `/cleanup` has no counts to mark, only a queue to act on.
 *
 * Renders for exactly the two verdicts that name a file, and the guard is
 * written as an allow-list rather than as `!== 'no-skew'`. The union gained
 * three quiet members on 2026-08-25, and only these two have copy: the key
 * below is built by interpolation, so a verdict that slipped through would ask
 * i18next for `caveat.truncated.insufficient-data.title` and i18next renders a
 * missing key as the key string itself — a raw dotted path on a live page in
 * ten languages, which is the failure mode GH#78 already tracks.
 *
 * `insufficient-data` is deliberately silent *here* and not silent everywhere:
 * it is reported to analytics on every parse. Telling a reader "we could not
 * check whether your export was cut short" is copy, in ten languages, aimed at
 * a population nobody has measured yet — so the rate gets measured first. The
 * wording call belongs to lumen-cro, not to this component.
 */
export function TruncatedFileCaveat({
  truncated,
  context = 'list',
}: {
  truncated: RelationshipSkew;
  context?: 'list' | 'cleanup';
}) {
  const { t } = useTranslation('results');
  // The article exists in English only, so only the English interface links to it.
  const isEnglish = useLanguagePrefix() === '';

  if (truncated !== 'followers' && truncated !== 'following') return null;

  const shortKey =
    context === 'list'
      ? (`caveat.truncated.${truncated}.short` as const)
      : truncated === 'followers'
        ? 'caveat.truncated.cleanupShort'
        : 'caveat.truncated.cleanupShortFollowing';

  return (
    <CaveatAlert
      className="rounded-2xl px-3.5"
      title={t(`caveat.truncated.${truncated}.title`)}
      body={
        <>
          {t(shortKey)}
          {/* Native, so it opens before React is ready. Its own marker: the browser's ignores RTL styling. */}
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer touch-manipulation list-none items-center gap-2 rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span>{t('caveat.truncated.more')}</span>
              <ChevronDown
                className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p>{t(`caveat.truncated.${truncated}.body`)}</p>
            {isEnglish && (
              <PrefixedLink
                to="/docs/instagram-export#step-3-set-date-range-to-all-time"
                className="flex min-h-11 w-fit items-center font-semibold underline underline-offset-4"
              >
                How to set the date range
              </PrefixedLink>
            )}
          </details>
        </>
      }
    />
  );
}
