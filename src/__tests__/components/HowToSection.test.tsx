import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen, within } from '@/__tests__/test-utils';
import userEvent from '@testing-library/user-event';
import howtoEN from '@/locales/en/howto.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

// Both shapes: the section asks for `wizard:…`, the date card reads its own namespace.
vi.mock('react-i18next', () => createI18nMock({ ...wizardEN, ...howtoEN, wizard: wizardEN }));
vi.mock('@/lib/analytics', () => ({ analytics: { linkClick: vi.fn() } }));

import { HowToSection } from '@/components/HowToSection';
import { ACCOUNTS_CENTER_URL } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';

const STEPS = Object.values(howtoEN.steps);
const { guide } = wizardEN;

const show = (path = '/') =>
  renderWithRouter(<HowToSection />, { initialEntries: [path] }).container;

const card = (title: string): HTMLElement =>
  screen
    .getAllByRole('heading', { level: 3 })
    .find(heading => heading.textContent?.startsWith(title))!
    .closest('li')!;

const schemaIn = (container: HTMLElement) =>
  JSON.parse(container.querySelector('script[type="application/ld+json"]')!.innerHTML);

describe('HowToSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is the section the hero scrolls to', () => {
    const section = show().querySelector('#how-it-works')!;
    expect(within(section as HTMLElement).getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByText(howtoEN.subtitle)).toBeInTheDocument();
  });

  it('has five steps, each with its title and text', () => {
    expect(show().querySelectorAll('#how-it-works ol > li')).toHaveLength(5);
    expect(STEPS).toHaveLength(5);
    for (const { title, description } of STEPS) {
      expect(card(title)).toHaveTextContent(description);
    }
  });

  it('marks only the date range as critical, and draws the setting', () => {
    show();
    expect(screen.getAllByText(howtoEN.important)).toHaveLength(1);
    const dateRange = card(howtoEN.steps['3'].title);
    expect(dateRange).toHaveTextContent(howtoEN.important);
    for (const value of [guide.dateRange.label, guide.dateRange.from, guide.dateRange.to]) {
      expect(within(dateRange).getByText(value)).toBeInTheDocument();
    }
  });

  it('ships no recordings', () => {
    expect(show().querySelector('video, img')).toBeNull();
  });

  describe('JSON-LD', () => {
    it('lists the same five steps as the page', () => {
      const schema = schemaIn(show());
      expect(schema['@type']).toBe('HowTo');
      expect(schema.name).toBe(howtoEN.schema.name);
      expect(
        schema.step.map(({ position, name, text }: Record<string, unknown>) => [
          position,
          name,
          text,
        ])
      ).toEqual(STEPS.map(({ title, description }, i) => [i + 1, title, description]));
    });

    it('carries no step image, so nothing competes for the search thumbnail', () => {
      for (const step of schemaIn(show()).step) expect(step).not.toHaveProperty('image');
    });

    it('asks for an Instagram account and nothing else', () => {
      const schema = schemaIn(show());
      expect(schema.supply).toEqual([
        { '@type': 'HowToSupply', name: howtoEN.schema.supplies.account },
      ]);
      expect(schema.tool).toEqual([{ '@type': 'HowToTool', name: howtoEN.schema.tool }]);
      expect(schema.estimatedCost).toEqual({
        '@type': 'MonetaryAmount',
        currency: 'USD',
        value: '0',
      });
    });
  });

  describe('links', () => {
    it('sends step 1 to the Meta page in a new tab, never locale-prefixed', async () => {
      show('/id');
      const link = within(card(STEPS[0]!.title)).getByRole('link');
      expect(link).toHaveAccessibleName(expect.stringContaining(guide.openMeta));
      expect(link).toHaveAttribute('href', ACCOUNTS_CENTER_URL);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));

      await userEvent.click(link);
      expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
    });

    it.each([
      ['/', ''],
      ['/id', '/id'],
    ])(
      'at %s: the last step goes to the upload page, the closing button to the guide',
      (path, prefix) => {
        show(path);
        expect(within(card(STEPS[4]!.title)).getByRole('link')).toHaveAttribute(
          'href',
          `${prefix}/upload`
        );
        expect(screen.getByText(howtoEN.cta.title)).toBeInTheDocument();
        expect(screen.getByText(howtoEN.cta.subtitle)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: howtoEN.cta.button })).toHaveAttribute(
          'href',
          `${prefix}/upload?guide=1`
        );
      }
    );

    it('leaves the steps in between without a link', () => {
      show();
      for (const { title } of STEPS.slice(1, -1)) {
        expect(within(card(title)).queryAllByRole('link'), title).toHaveLength(0);
      }
    });
  });
});
