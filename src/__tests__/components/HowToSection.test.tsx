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
import { TOUCH_ONLY } from '@/components/guide/ExportPath';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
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

// The home page is prerendered, so both device variants are in the markup and CSS hides one.
const TOUCH_ONLY = '[@media(hover:hover)]:hidden';
const POINTER_ONLY = '[@media(hover:none)]:hidden';

const inVariant = (link: HTMLElement, variant: string) =>
  link.closest(`[class~="${CSS.escape(variant)}"]`) !== null;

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
    for (const { title, description } of STEPS.slice(1)) {
      expect(card(title)).toHaveTextContent(description);
    }
  });

  it('draws step 1 as the path panel of the guide, not as a paragraph', () => {
    show();
    const first = card(STEPS[0]!.title);
    expect(first).not.toHaveTextContent(STEPS[0]!.description);
    for (const row of [
      guide.path.profile,
      guide.path.account,
      guide.path.info,
      guide.path.export,
    ]) {
      expect(within(first).getByText(row)).toBeInTheDocument();
    }
    // On a computer step 1 is the Meta page, not the app's menus: the panel is touch-only.
    const panel = within(first).getByText(guide.path.profile).closest('.rounded-\\[14px\\]');
    expect(panel).toHaveClass(TOUCH_ONLY);
  });

  it('draws the date setting and no badge, without repeating the description under it', () => {
    show();
    const dateRange = card(howtoEN.steps['3'].title);
    for (const value of [guide.dateRange.label, guide.dateRange.from, guide.dateRange.to]) {
      expect(within(dateRange).getByText(value)).toBeInTheDocument();
    }
    expect(within(dateRange).queryByText(guide.dateRange.rest)).toBeNull();
  });

  it('ends the track on the logo, reached by a line that runs into the brand colour', () => {
    show();
    const last = card(STEPS[4]!.title);
    expect(last.querySelector('svg[aria-label="SafeUnfollow logo"]')).not.toBeNull();
    expect(within(last).queryByText('5')).toBeNull();
    expect(card(STEPS[3]!.title).className).toContain('before:to-brand-mid');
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
    it('on a touch device sends step 1 to the app, with the browser as the fallback', async () => {
      show('/id');
      const links = within(card(STEPS[0]!.title)).getAllByRole('link');
      const [app, browser, ...rest] = links.filter(link => inVariant(link, TOUCH_ONLY));
      expect(rest).toHaveLength(0);
      expect(app).toHaveAccessibleName(expect.stringContaining(guide.openInstagram));
      expect(app).toHaveAttribute('href', INSTAGRAM_APP_URL);
      expect(browser).toHaveAccessibleName(expect.stringContaining(guide.openInBrowser));
      expect(browser).toHaveAttribute('href', ACCOUNTS_CENTER_URL);
      for (const link of [app, browser]) {
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
      }

      await userEvent.click(app!);
      expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('instagram_app');
      vi.clearAllMocks();
      await userEvent.click(browser!);
      expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
    });

    it('on a computer sends step 1 to the Meta page in a new tab, never locale-prefixed', async () => {
      show('/id');
      const links = within(card(STEPS[0]!.title)).getAllByRole('link');
      expect(links).toHaveLength(3);
      for (const link of links) {
        expect(inVariant(link, TOUCH_ONLY)).not.toBe(inVariant(link, POINTER_ONLY));
      }
      const [meta, ...rest] = links.filter(link => inVariant(link, POINTER_ONLY));
      expect(rest).toHaveLength(0);
      expect(meta).toHaveAccessibleName(expect.stringContaining(guide.openMeta));
      expect(meta).toHaveAttribute('href', ACCOUNTS_CENTER_URL);
      expect(meta).toHaveAttribute('target', '_blank');
      expect(meta).toHaveAttribute('rel', expect.stringContaining('noopener'));

      await userEvent.click(meta!);
      expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
    });

    it('animates the buttons by transform only', () => {
      show();
      for (const link of screen.getAllByRole('link')) {
        expect(link.className).not.toMatch(/\btransition-all\b/);
      }
    });

    it('opens the guide from the closing button, which promises no video', () => {
      show();
      const button = screen.getByRole('link', { name: howtoEN.cta.button });
      expect(button.querySelector('svg')).toBeNull();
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
