import { useTranslation } from 'react-i18next';
import { CaveatAlert } from './CaveatAlert';

/**
 * Says out loud that the follow-request counts may be short or empty, because
 * the file they come from was found and not understood (GH#41).
 *
 * `badges.pending` and `badges.permanent` fall to 0 in that case and
 * `FilterChips` sweeps them into "empty categories", so without this notice the
 * page claims "no pending requests" off a file it could not read. It used to
 * warn about `notFollowingBack` as well; that badge no longer depends on the
 * request files (GH#406).
 *
 * The closing sentence is load-bearing — without it a reader who distrusts one
 * number distrusts the page — but it names only what is actually safe.
 *
 * The amber shell, the warning icon and the `role="status"` override live in
 * `CaveatAlert`, shared with the truncation caveat — that override is an
 * accessibility decision rather than styling, and it was previously held, and
 * explained, in two files at once.
 */
export function FollowRequestsCaveat() {
  const { t } = useTranslation('results');

  return (
    <CaveatAlert title={t('caveat.followRequests.title')} body={t('caveat.followRequests.body')} />
  );
}
