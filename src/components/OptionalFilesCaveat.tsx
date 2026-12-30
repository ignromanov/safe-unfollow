import type { BadgeKey } from '@/core/types';
import { useTranslation } from 'react-i18next';
import { CaveatAlert } from './CaveatAlert';

/**
 * Says out loud that one or more non-request optional lists (such as Close
 * friend, Restricted, Unfollowed by you or Dismissed suggestion) may be empty
 * or short because their file was present in the export and could not be read
 * (GH#117).
 *
 * Without this notice those badges fall to 0, `ListRail`/`ListMenu` hide them,
 * and `FilterChips` sweeps them into "empty categories" — leaving the reader
 * unable to tell "you have none" from "we could not read the file".
 *
 * Badge labels are pulled from the existing `badges.*` keys and joined with
 * `Intl.ListFormat` in the active locale, keeping the new copy to one sentence
 * and one interpolation across all ten languages.
 */
export function OptionalFilesCaveat({ badges }: { badges: readonly BadgeKey[] }) {
  const { t, i18n } = useTranslation('results');

  if (badges.length === 0) return null;

  const lists = new Intl.ListFormat(i18n.language, {
    style: 'long',
    type: 'conjunction',
  }).format(badges.map(badge => t(`badges.${badge}`)));

  return (
    <CaveatAlert
      title={t('caveat.optionalFiles.title')}
      body={t('caveat.optionalFiles.body', { lists })}
    />
  );
}
