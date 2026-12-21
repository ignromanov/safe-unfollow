import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import uploadEN from '@/locales/en/upload.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...uploadEN, wizard: wizardEN }));
vi.mock('@/lib/analytics', () => ({
  analytics: { uploadLinkSend: vi.fn(), linkClick: vi.fn() },
}));
vi.mock('@/lib/share-link', () => ({ shareUploadLink: vi.fn() }));
vi.mock('@/lib/calendar-reminder', () => ({ openCalendarReminder: vi.fn() }));

import { FRESH_ONLY, RETURNED_ONLY, UploadPanel } from '@/components/upload/UploadPanel';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { shareUploadLink } from '@/lib/share-link';

const { request, panel } = uploadEN;
const { guide } = wizardEN;
const uploadUrl = 'https://safeunfollow.app/upload';
const handlers = { onShowSteps: vi.fn(), onOpenGuide: vi.fn() };
// The page's file control: UploadZone owns the one file input and hands its control in.
const control = <button type="button">the file control</button>;

const show = (props: Partial<ComponentProps<typeof UploadPanel>> = {}) =>
  render(
    <UploadPanel
      variant="waiting"
      isResolved
      calls={1}
      uploadUrl={uploadUrl}
      isTouch={false}
      isProcessing={false}
      control={control}
      {...handlers}
      {...props}
    />
  );
const button = (name: string) => screen.getByRole('button', { name });
const filled = (container: HTMLElement) =>
  [...container.querySelectorAll('a, button')].filter(el => el.classList.contains('bg-primary'));

describe('UploadPanel', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it.each(['waiting', 'returned'] as const)(
    '%s walks the way back to the file in three numbered steps',
    variant => {
      show({ variant });
      const steps = screen.getAllByRole('listitem');
      expect(steps).toHaveLength(3);
      expect(steps[0]).toHaveTextContent(request.samePlace);
      expect(steps[0]).toHaveTextContent(guide.path.export);
      expect(steps[0]).toHaveTextContent(request.availableDownloads);
      expect(steps[1]).toHaveTextContent(request.download);
      expect(steps[1]).toHaveTextContent(request.downloadAgain);
      expect(steps[1]).toHaveTextContent(request.password);
      expect(steps.map(step => step.textContent?.charAt(0))).toEqual(['1', '2', '3']);
    }
  );

  it.each([
    [true, guide.openInstagram, INSTAGRAM_APP_URL, 'instagram_download'],
    [false, guide.openMeta, ACCOUNTS_CENTER_URL, 'meta_download'],
  ] as const)('touch=%s: step 1 links to "%s" and counts it', async (isTouch, name, href, type) => {
    show({ isTouch, variant: 'returned' });
    const link = screen.getByRole('link', { name: new RegExp(name) });
    expect(screen.getAllByRole('listitem')[0]).toContainElement(link);
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await userEvent.click(link);
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith(type);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('on a phone says to save the ZIP to Files, with the iPhone hint folded away', async () => {
    show({ isTouch: true });
    expect(screen.getAllByRole('listitem')[2]).toHaveTextContent(request.saveZip);
    const toggle = screen.getByText(request.findFileToggle);
    const details = toggle.closest('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
    expect(details).toContainElement(screen.getByText(request.findFile));
    await userEvent.click(toggle);
    expect(details).toHaveAttribute('open');
  });

  it('on a computer says to upload the ZIP here, without the iPhone hint', () => {
    show();
    expect(screen.getAllByRole('listitem')[2]).toHaveTextContent(request.uploadZip);
    expect(screen.queryByText(request.saveZip)).toBeNull();
    expect(screen.queryByText(request.findFileToggle)).toBeNull();
    expect(screen.queryByText(request.findFile)).toBeNull();
  });

  it.each([
    ['fresh', '/pip-start.webp'],
    ['waiting', '/pip-waiting.webp'],
    ['returned', '/pip-ready.webp'],
  ] as const)('%s shows Pip whole, 88px, as decoration', (variant, src) => {
    const { container } = show({ variant });
    const pip = container.querySelector('img');
    expect(pip).toHaveAttribute('src', src);
    expect(pip).toHaveAttribute('alt', '');
    expect(pip).toHaveAttribute('width', '88');
    expect(pip).toHaveAttribute('height', '88');
  });

  it('waiting: duration under the title, send-the-link is the one filled button', () => {
    const { container } = show();
    expect(screen.getByRole('heading', { level: 2, name: request.title })).toBeInTheDocument();
    expect(screen.getByText(request.duration)).toBeInTheDocument();
    expect(filled(container).map(el => el.textContent)).toEqual([request.sendLink]);
    // The control comes after send-the-link and before the steps.
    const buttons = screen.getAllByRole('button').map(el => el.textContent);
    expect(buttons.slice(0, 2)).toEqual([request.sendLink, 'the file control']);
  });

  it('asks a returner whether the file is ready, with the file control first', () => {
    show({ variant: 'returned' });
    expect(
      screen.getByRole('heading', { level: 2, name: request.titleReturned })
    ).toBeInTheDocument();
    expect(screen.getByText(request.returnedNote)).toBeInTheDocument();
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleName('the file control');
    expect(screen.queryByText(request.duration)).toBeNull();
    expect(screen.queryByRole('button', { name: request.sendLink })).toBeNull();
  });

  it.each(['fresh', 'waiting', 'returned'] as const)(
    '%s animates nothing with transition-all',
    variant => {
      const { container } = show({ variant, isTouch: true });
      expect(container.querySelector('.transition-all')).toBeNull();
    }
  );

  it.each(['fresh', 'waiting', 'returned'] as const)(
    '%s while a file is read keeps Pip, the title and the control, and folds the rest',
    variant => {
      const { container } = show({ variant, isProcessing: true, isTouch: true });
      expect(container.querySelector('img')).not.toBeNull();
      expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
      expect(screen.getAllByRole('button').map(el => el.textContent)).toEqual(['the file control']);
      expect(screen.queryAllByRole('listitem')).toHaveLength(0);
      expect(screen.queryAllByRole('link')).toHaveLength(0);
      expect(screen.queryByText(request.findFileToggle)).toBeNull();
    }
  );

  // The link that was tapped sits below the fold on a phone, and this block appears above it.
  it('comes into view when it appears as an answer out of sight, and stays put for a returner', () => {
    const { unmount } = show();
    // `start`: the block is taller than a phone screen, and `nearest` would show its end.
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start' });
    unmount();

    show({ variant: 'returned' });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  // "I already requested it" in the guide: the dialog closes over a page whose panel is on screen.
  it('does not scroll when the answer appears where the reader is already looking', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 220,
    } as DOMRect);
    show();
    expect(scrollIntoView).not.toHaveBeenCalled();
    vi.mocked(Element.prototype.getBoundingClientRect).mockRestore();
  });

  it('comes into view again each time it is called up', () => {
    const { rerender } = show();
    rerender(
      <UploadPanel
        variant="waiting"
        isResolved
        calls={2}
        uploadUrl={uploadUrl}
        isTouch={false}
        isProcessing={false}
        control={control}
        {...handlers}
      />
    );
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('fresh: asks whether the ZIP is here, says to upload it as is, and links the guide', async () => {
    show({ variant: 'fresh' });
    expect(screen.getByRole('heading', { level: 2, name: panel.title })).toBeInTheDocument();
    expect(screen.getByText(panel.note)).toBeInTheDocument();
    const buttons = screen.getAllByRole('button').map(el => el.textContent);
    expect(buttons).toEqual(['the file control', panel.noFile]);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    await userEvent.click(button(panel.noFile));
    expect(handlers.onOpenGuide).toHaveBeenCalledTimes(1);
  });

  it('fresh never scrolls: nobody called it up', () => {
    show({ variant: 'fresh' });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('offers no way to hide the block: the fresh panel is the fallback, not an empty page', () => {
    show({ variant: 'returned' });
    expect(screen.queryByRole('button', { name: /hide/i })).toBeNull();
  });

  // Prerendered HTML cannot read storage. Both possible panels are in it, and the mark the head
  // script sets on <html> picks one by CSS before the first paint.
  describe('before storage is read', () => {
    it('carries the fresh and the returned head, each behind its CSS gate', () => {
      show({ variant: 'fresh', isResolved: false });
      const fresh = screen.getByRole('heading', { level: 2, name: panel.title });
      const returned = screen.getByRole('heading', { level: 2, name: request.titleReturned });
      expect(fresh.closest(`[class~="${FRESH_ONLY}"]`)).not.toBeNull();
      expect(returned.closest(`[class~="${RETURNED_ONLY.split(' ')[1]}"]`)).not.toBeNull();
    });

    it('carries the guide link for one and the way back for the other', () => {
      show({ variant: 'fresh', isResolved: false });
      const link = button(panel.noFile);
      expect(link.closest(`[class~="${FRESH_ONLY}"]`)).not.toBeNull();
      const steps = screen.getAllByRole('listitem');
      expect(steps).toHaveLength(3);
      expect(steps[0].closest(`[class~="${RETURNED_ONLY.split(' ')[1]}"]`)).not.toBeNull();
    });

    it('never scrolls', () => {
      show({ variant: 'fresh', isResolved: false });
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('holds one copy of everything once storage is read', () => {
      show({ variant: 'returned' });
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
      expect(screen.queryByText(panel.noFile)).toBeNull();
    });
  });

  it.each([
    ['shared', 'share', null],
    ['copied', 'copy', request.linkCopied],
  ] as const)('counts a link that was really %s', async (result, method, note) => {
    vi.mocked(shareUploadLink).mockResolvedValue(result);
    show({ isTouch: true });
    await userEvent.click(button(request.sendLink));
    expect(shareUploadLink).toHaveBeenCalledExactlyOnceWith(uploadUrl, true);
    await waitFor(() => expect(analytics.uploadLinkSend).toHaveBeenCalledExactlyOnceWith(method));
    if (note) expect(screen.getByText(note)).toBeInTheDocument();
    else expect(screen.queryByText(request.linkCopied)).toBeNull();
  });

  it('claims nothing when the reader closes the share menu', async () => {
    vi.mocked(shareUploadLink).mockResolvedValue('cancelled');
    show();
    await userEvent.click(button(request.sendLink));
    expect(screen.queryByText(request.linkCopied)).toBeNull();
    expect(analytics.uploadLinkSend).not.toHaveBeenCalled();
  });

  it('shows the address to copy by hand when the browser refuses', async () => {
    vi.mocked(shareUploadLink).mockResolvedValue('failed');
    show();
    await userEvent.click(button(request.sendLink));
    expect(await screen.findByText(uploadUrl)).toBeInTheDocument();
    expect(analytics.uploadLinkSend).not.toHaveBeenCalled();
  });

  it('sets the reminder with its own words', async () => {
    show();
    await userEvent.click(button(request.remind));
    expect(openCalendarReminder).toHaveBeenCalledExactlyOnceWith(
      request.reminderTitle,
      request.reminderDetails
    );
  });

  it.each([
    ['waiting', request.showSteps, 'onShowSteps'],
    ['returned', request.showSteps, 'onShowSteps'],
  ] as const)('%s: "%s" does what it says', async (variant, name, handler) => {
    show({ variant });
    await userEvent.click(button(name));
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });

  // The step-1 link is the way back to the file, not a new request: it must not ask again.
  it("following step 1 calls none of the block's own actions", async () => {
    show({ isTouch: true });
    await userEvent.click(screen.getByRole('link'));
    for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled();
  });
});
