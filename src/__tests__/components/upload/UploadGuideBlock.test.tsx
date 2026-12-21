import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';

vi.mock('react-i18next', () => createI18nMock(wizardEN));

vi.mock('@/lib/analytics', () => ({ analytics: { linkClick: vi.fn() } }));

import { UploadGuideBlock } from '@/components/upload/UploadGuideBlock';
import { analytics } from '@/lib/analytics';

const { entry, guide } = wizardEN;

// The page is prerendered, so both device variants are in the markup and CSS hides one.
const TOUCH_ONLY = '[@media(hover:hover)]:hidden';
const POINTER_ONLY = '[@media(hover:none)]:hidden';

const inVariant = (link: HTMLElement, variant: string) =>
  link.closest(`[class~="${CSS.escape(variant)}"]`) !== null;

/** The links shown on one kind of device: those inside, or carrying, its CSS switch. */
const linksBy = (variant: string) =>
  screen.getAllByRole('link').filter(link => inVariant(link, variant));

describe('UploadGuideBlock', () => {
  const onMetaLink = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    render(<UploadGuideBlock onMetaLink={onMetaLink} />);
  });

  it('names both paths, because this page is prerendered before the device is known', () => {
    // Four steps, then the finish row with our address.
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(within(rows[0]).getByText(guide.path.info)).toBeInTheDocument();
    expect(
      within(rows[0]).getByText(guide.steps.openExport.web.split(' › ')[0])
    ).toBeInTheDocument();
  });

  it('on a touch device sends the reader to the app, with the browser as the fallback', async () => {
    const [app, browser, ...rest] = linksBy(TOUCH_ONLY);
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
    expect(onMetaLink).toHaveBeenCalledTimes(1);
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('instagram_app');

    vi.clearAllMocks();
    await userEvent.click(browser!);
    expect(onMetaLink).toHaveBeenCalledTimes(1);
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
  });

  it('on a computer keeps one link, to the Meta page, and reports the click once', async () => {
    const [cta, ...rest] = linksBy(POINTER_ONLY);
    expect(rest).toHaveLength(0);
    expect(cta).toHaveAccessibleName(expect.stringContaining(guide.openMeta));
    expect(cta).toHaveAttribute('href', ACCOUNTS_CENTER_URL);
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', expect.stringContaining('noopener'));

    await userEvent.click(cta!);

    expect(onMetaLink).toHaveBeenCalledTimes(1);
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
  });

  it('shows every link on one kind of device only, so the Meta page is never offered twice', () => {
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(inVariant(link, TOUCH_ONLY)).not.toBe(inVariant(link, POINTER_ONLY));
    }
  });

  it('animates the buttons by transform only', () => {
    for (const link of screen.getAllByRole('link')) {
      expect(link.className).not.toMatch(/\btransition-all\b/);
    }
  });

  it('keeps the two highest-CTR messages and the time cost', () => {
    for (const line of [...Object.values(entry.trust), ...Object.values(entry.timeCost)]) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
  });

  it('heads the section at level 2: UploadZone owns the page heading', () => {
    expect(screen.getByRole('heading', { level: 2, name: entry.title })).toBeInTheDocument();
  });

  // Ignat, 2026-12-21: on /upload the one filled action is the upload button in the panel.
  it('draws its links to Instagram and Meta outlined, never filled', () => {
    for (const link of screen.getAllByRole('link')) expect(link).not.toHaveClass('bg-primary');
    const meta = linksBy(POINTER_ONLY)[0]!;
    expect(meta).toHaveClass('border');
  });
});
