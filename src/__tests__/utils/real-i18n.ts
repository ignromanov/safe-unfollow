/**
 * Real i18next for a component suite whose strings have plural forms and formatted numbers,
 * which the shared mock cannot render. The suite also has to `vi.unmock('react-i18next')`.
 */
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';

export async function initRealI18n() {
  await createInstance()
    .use(initReactI18next)
    .init({
      lng: 'en',
      fallbackLng: false,
      ns: ['results', 'common'],
      defaultNS: 'results',
      resources: { en: { results: resultsEN, common: commonEN } },
      interpolation: { escapeValue: false },
    });
}
