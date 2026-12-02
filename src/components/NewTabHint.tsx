import { useTranslation } from 'react-i18next';

/**
 * Screen-reader note for a `target="_blank"` link, in the page's language. Sits inside the
 * link so it becomes part of the accessible name.
 */
export function NewTabHint() {
  const { t } = useTranslation('common');
  return <span className="sr-only"> ({t('a11y.opensInNewTab')})</span>;
}
