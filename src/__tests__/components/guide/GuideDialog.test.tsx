import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';

const locale = vi.hoisted(() => ({ language: 'en' }));

vi.mock('react-i18next', () => {
  const mock = createI18nMock(wizardEN);
  return {
    ...mock,
    useTranslation: (ns?: string) => ({ ...mock.useTranslation(ns), i18n: locale }),
  };
});

vi.mock('@/lib/analytics', () => ({
  analytics: { linkClick: vi.fn(), guideOpen: vi.fn() },
}));

vi.mock('@/lib/stats/guide-events', () => ({ guideTelemetry: { close: vi.fn() } }));

import { GuideDialog } from '@/components/guide/GuideDialog';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';
import { guideTelemetry } from '@/lib/stats/guide-events';

const { guide } = wizardEN;

const handlers = { onMetaLink: vi.fn(), onRequested: vi.fn(), onClose: vi.fn() };

const element = (props: Partial<ComponentProps<typeof GuideDialog>> = {}) => (
  <GuideDialog open step={null} source="zone" isTouch {...handlers} {...props} />
);

const hrefs = () => screen.getAllByRole('link').map(link => link.getAttribute('href'));
const link = (name: string) =>
  screen.getByRole('link', { name: new RegExp(name.replace('?', '\\?')) });

describe('GuideDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    locale.language = 'en';
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('is named by the result it promises, and described by what it needs', () => {
    render(element());
    expect(screen.getByRole('dialog', { name: guide.title })).toHaveAccessibleDescription(
      guide.lead
    );
  });

  it('opens with focus on the dialog, so no ring is drawn around the steps', () => {
    render(element());
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('below sm is a bottom panel as tall as its content, and a centred popup from sm', () => {
    render(element());
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass(
      'max-sm:bottom-0',
      'max-sm:top-auto',
      'max-sm:rounded-t-3xl',
      'max-sm:data-[state=open]:slide-in-from-bottom',
      'max-h-svh',
      'sm:max-w-lg',
      'sm:rounded-3xl'
    );
    expect(dialog.className).not.toMatch(/(^|\s)h-svh(\s|$)/);
    expect(dialog).not.toHaveClass('rounded-none');

    const steps = screen.getByRole('group', { name: guide.title });
    expect(steps).toHaveClass('overflow-y-auto', 'overscroll-contain', 'scroll-shadow-y');
    const footer = link(guide.openInstagram).parentElement as HTMLElement;
    expect(footer.className).toContain('env(safe-area-inset-bottom)');
  });

  it('on a phone leads to Instagram, with the Meta page as the way out', () => {
    render(element());
    expect(hrefs()).toEqual([INSTAGRAM_APP_URL, ACCOUNTS_CENTER_URL]);
    expect(link(guide.openInstagram)).toHaveClass('bg-primary');
    expect(link(guide.openInstagram)).not.toHaveClass('transition-all');
    expect(link(guide.openInBrowser)).not.toHaveClass('bg-primary');
    expect(screen.getByText(guide.path.info)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: guide.alreadyRequested })).toBeInTheDocument();
  });

  it('on a phone puts the screenshot line right above the main button', () => {
    render(element());
    const tip = screen.getByText(guide.screenshot);
    expect(
      tip.compareDocumentPosition(link(guide.openInstagram)) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: guide.title })).not.toContainElement(tip);
  });

  it('on a computer has one Meta link, the Meta page as step 1, and no screenshot line', () => {
    render(element({ isTouch: false }));
    expect(hrefs()).toEqual([ACCOUNTS_CENTER_URL]);
    expect(link(guide.openMeta)).toHaveClass('bg-primary');
    expect(screen.queryByText(guide.path.info)).toBeNull();
    expect(screen.queryByText(guide.screenshot)).toBeNull();
    expect(screen.getByRole('button', { name: guide.alreadyRequested })).toBeInTheDocument();
  });

  it('ends the track on our logo and address, with Pip beside step 4', () => {
    render(element());
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(within(rows[4]).getByText('safeunfollow.app').tagName).toBe('BDI');
    expect(rows[4].querySelector('svg[aria-label="SafeUnfollow logo"]')).not.toBeNull();
    expect(rows[3].querySelector('img')).toHaveAttribute('src', '/pip-guide.webp');
  });

  it('in Arabic turns the panel and Pip to read right to left', () => {
    locale.language = 'ar';
    render(element());
    expect(screen.getByRole('dialog')).toHaveAttribute('dir', 'rtl');
    expect(screen.getAllByRole('listitem')[3].querySelector('img')).toHaveAttribute(
      'src',
      '/pip-guide-rtl.webp'
    );
  });

  it('keeps the privacy line under the steps, by a shield', () => {
    render(element());
    const line = screen.getByText(guide.privacy).parentElement as HTMLElement;
    expect(line.querySelector('svg')).toHaveClass('text-success');
  });

  it.each([
    [guide.openInstagram, 'instagram_app'],
    [guide.openInBrowser, 'meta_accounts'],
  ])('reports "%s" once, by its own name', async (name, type) => {
    render(element());
    await userEvent.click(link(name));
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith(type);
    expect(handlers.onMetaLink).toHaveBeenCalledTimes(1);
  });

  it('reports the Meta page on a computer by its own name', async () => {
    render(element({ isTouch: false }));
    await userEvent.click(link(guide.openMeta));
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
    expect(handlers.onMetaLink).toHaveBeenCalledTimes(1);
  });

  it('takes "I already requested the file" as a request, not as a closed guide', async () => {
    render(element());
    await userEvent.click(screen.getByRole('button', { name: guide.alreadyRequested }));
    expect(handlers.onRequested).toHaveBeenCalledTimes(1);
    expect(handlers.onMetaLink).not.toHaveBeenCalled();
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape', async () => {
    render(element());
    await userEvent.keyboard('{Escape}');
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  it('marks the step it was opened at with a filled tile', () => {
    render(element({ step: 'dateRange' }));
    const row = screen.getAllByRole('listitem')[2];
    expect(row).toHaveAttribute('aria-current', 'step');
    expect(row.firstElementChild).toHaveClass('bg-primary');
  });

  it('fires guide_open once per opening, with the step number', () => {
    const { rerender } = render(element({ source: 'error', step: 'dateRange' }));
    expect(analytics.guideOpen).toHaveBeenCalledExactlyOnceWith('error', 3);

    rerender(element({ source: 'error', step: 'dateRange', open: false }));
    rerender(element({ source: 'zone', step: null }));
    expect(vi.mocked(analytics.guideOpen).mock.calls).toEqual([
      ['error', 3],
      ['zone', undefined],
    ]);
  });

  describe('guide_close', () => {
    let now = 0;

    beforeEach(() => {
      now = 1_000;
      vi.spyOn(performance, 'now').mockImplementation(() => now);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each<[string, () => Promise<unknown>]>([
      ['instagram_app', () => userEvent.click(link(guide.openInstagram))],
      ['meta_accounts', () => userEvent.click(link(guide.openInBrowser))],
      [
        'requested',
        () => userEvent.click(screen.getByRole('button', { name: guide.alreadyRequested })),
      ],
      ['dismiss', () => userEvent.keyboard('{Escape}')],
    ])('names the way out: %s', async (via, act) => {
      const { rerender } = render(element());
      await act();
      expect(guideTelemetry.close).not.toHaveBeenCalled();

      now = 13_000;
      rerender(element({ open: false }));
      expect(guideTelemetry.close).toHaveBeenCalledExactlyOnceWith('zone', via, 12_000);
    });

    it('takes a closing no control asked for as Back', () => {
      const { rerender } = render(element());
      rerender(element({ open: false }));
      expect(guideTelemetry.close).toHaveBeenCalledExactlyOnceWith('zone', 'back', 0);
    });

    it('keeps the source and the start of the opening when the props change under it', () => {
      const { rerender } = render(element({ source: 'error' }));
      now = 5_000;
      rerender(element({ source: 'error', step: 'dateRange' }));
      now = 9_000;
      // The hook reports 'url' from the moment the guide is closed.
      rerender(element({ source: 'url', open: false }));
      expect(guideTelemetry.close).toHaveBeenCalledExactlyOnceWith('error', 'back', 8_000);
    });

    it('starts the reason and the time again on the next opening', async () => {
      const { rerender } = render(element());
      await userEvent.keyboard('{Escape}');
      rerender(element({ open: false }));

      now = 100_000;
      rerender(element({ source: 'waiting' }));
      now = 104_000;
      rerender(element({ source: 'waiting', open: false }));
      rerender(element({ source: 'url', open: false }));
      expect(vi.mocked(guideTelemetry.close).mock.calls).toEqual([
        ['zone', 'dismiss', 0],
        ['waiting', 'back', 4_000],
      ]);
    });
  });
});
