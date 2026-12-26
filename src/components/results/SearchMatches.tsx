import { useTranslation } from 'react-i18next';

/**
 * "12 of 150" between the search field and the rows, so the field stays put while the reader types.
 * The live region is there before its text: one that mounts with its text announces nothing.
 */
export function SearchMatches({
  count,
  matches,
}: {
  /** Size of the list without the search; `null`: not known. */
  count: number | null;
  /** Set only while a search is on. */
  matches: number | null;
}) {
  const { t } = useTranslation('results');
  return (
    <div aria-live="polite">
      {count !== null && matches !== null && (
        <p className="mb-3 text-[15px] font-medium text-muted-foreground">
          {t('lists.matches', { matches, total: count })}
        </p>
      )}
    </div>
  );
}
