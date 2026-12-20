import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';

vi.mock('react-i18next', () => createI18nMock(wizardEN));

vi.mock('@/lib/analytics', () => ({
  analytics: { linkClick: vi.fn(), guideOpen: vi.fn() },
}));

import { GuideDialog } from '@/components/guide/GuideDialog';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';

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

  it('on a phone leads to Instagram, with the Meta page as the way out', () => {
    render(element());
    expect(hrefs()).toEqual([INSTAGRAM_APP_URL, ACCOUNTS_CENTER_URL]);
    expect(link(guide.openInstagram)).toHaveClass('bg-primary');
    expect(link(guide.openInBrowser)).not.toHaveClass('bg-primary');
    expect(screen.getByText(guide.steps.openExport.app)).toBeInTheDocument();
    expect(screen.getByText(guide.screenshot)).toBeInTheDocument();
  });

  it('on a computer has one Meta link and no screenshot line', () => {
    render(element({ isTouch: false }));
    expect(hrefs()).toEqual([ACCOUNTS_CENTER_URL]);
    expect(link(guide.openMeta)).toHaveClass('bg-primary');
    expect(screen.getByText(guide.steps.openExport.web)).toBeInTheDocument();
    expect(screen.queryByText(guide.screenshot)).toBeNull();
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

  it('marks the step it was opened at', () => {
    render(element({ step: 'dateRange' }));
    expect(screen.getAllByRole('listitem')[2]).toHaveAttribute('aria-current', 'step');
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
});
