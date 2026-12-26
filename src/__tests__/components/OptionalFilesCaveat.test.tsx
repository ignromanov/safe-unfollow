import { screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '@/__tests__/test-utils';
import { initRealI18n } from '@/__tests__/utils/real-i18n';
import resultsEN from '@/locales/en/results.json';
import resultsRU from '@/locales/ru/results.json';

vi.unmock('react-i18next');

import { OptionalFilesCaveat } from '@/components/OptionalFilesCaveat';

beforeAll(initRealI18n);

describe('OptionalFilesCaveat (GH#117)', () => {
  it('renders nothing when no optional file failed', () => {
    const { container } = renderWithRouter(<OptionalFilesCaveat badges={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('names a single unreadable badge and announces politely via role="status"', () => {
    renderWithRouter(<OptionalFilesCaveat badges={['close']} />);

    const live = screen.getByRole('status');
    expect(live).toHaveTextContent(resultsEN.caveat.optionalFiles.title);
    expect(live).toHaveTextContent(resultsEN.badges.close);
    expect(live).not.toHaveTextContent('{{');
  });

  it('formats multiple unreadable badges with Intl.ListFormat in English', () => {
    renderWithRouter(<OptionalFilesCaveat badges={['restricted', 'close', 'unfollowed']} />);

    const expectedList = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format([
      resultsEN.badges.restricted,
      resultsEN.badges.close,
      resultsEN.badges.unfollowed,
    ]);
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent(expectedList);
  });

  it('formats the badge list in the active non-English locale', async () => {
    const ruI18n = createInstance();
    await ruI18n.init({
      lng: 'ru',
      fallbackLng: false,
      ns: ['results'],
      defaultNS: 'results',
      resources: { ru: { results: resultsRU } },
      interpolation: { escapeValue: false },
    });

    renderWithRouter(
      <I18nextProvider i18n={ruI18n}>
        <OptionalFilesCaveat badges={['close', 'unfollowed']} />
      </I18nextProvider>
    );

    const expectedList = new Intl.ListFormat('ru', { style: 'long', type: 'conjunction' }).format([
      resultsRU.badges.close,
      resultsRU.badges.unfollowed,
    ]);
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent(resultsRU.caveat.optionalFiles.title);
    expect(live).toHaveTextContent(expectedList);
  });

  it('reassures only about the core counts and never claims "everything else"', () => {
    renderWithRouter(<OptionalFilesCaveat badges={['unfollowed']} />);

    const live = screen.getByRole('status');
    expect(live.textContent).toMatch(/followers/i);
    expect(live.textContent).toMatch(/following/i);
    expect(live.textContent).toMatch(/mutuals/i);
    expect(live.textContent).toContain(resultsEN.badges.notFollowingBack);
    expect(live.textContent).not.toMatch(/everything else/i);
  });
});
