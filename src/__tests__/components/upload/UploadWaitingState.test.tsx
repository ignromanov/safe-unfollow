import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import uploadEN from '@/locales/en/upload.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(uploadEN));
vi.mock('@/lib/analytics', () => ({ analytics: { uploadLinkSend: vi.fn() } }));
vi.mock('@/lib/share-link', () => ({ shareUploadLink: vi.fn() }));
vi.mock('@/lib/calendar-reminder', () => ({ openCalendarReminder: vi.fn() }));

import { UploadWaitingState } from '@/components/upload/UploadWaitingState';
import { analytics } from '@/lib/analytics';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { shareUploadLink } from '@/lib/share-link';

const { request } = uploadEN;
const uploadUrl = 'https://safeunfollow.app/upload';
const handlers = { onUploadNow: vi.fn(), onShowSteps: vi.fn(), onHide: vi.fn() };

const show = (props: Partial<ComponentProps<typeof UploadWaitingState>> = {}) =>
  render(
    <UploadWaitingState
      variant="waiting"
      uploadUrl={uploadUrl}
      isTouch={false}
      {...handlers}
      {...props}
    />
  );
const button = (name: string) => screen.getByRole('button', { name });

describe('UploadWaitingState', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it.each(['waiting', 'returned'] as const)(
    '%s says where the file is, why a password is asked and where iPhone put it',
    variant => {
      show({ variant, isTouch: true });
      expect(screen.getByText(request.where)).toBeInTheDocument();
      expect(screen.getByText(request.password)).toBeInTheDocument();
      expect(screen.getByText(request.findFile)).toBeInTheDocument();
    }
  );

  it('leaves the phone hints out on a computer', () => {
    show();
    expect(screen.getByText(request.duration)).toBeInTheDocument();
    expect(screen.queryByText(request.findFile)).toBeNull();
    expect(screen.queryByText(request.phone)).toBeNull();
  });

  it('asks a returner whether the file is ready, upload first', () => {
    show({ variant: 'returned' });
    expect(
      screen.getByRole('heading', { level: 2, name: request.titleReturned })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleName(request.upload);
    expect(screen.queryByText(request.duration)).toBeNull();
  });

  // The link that was tapped sits below the fold on a phone, and this block appears above it.
  it('comes into view when it appears as an answer, and stays put for a returner', () => {
    const { unmount } = show();
    // `start`: the block is taller than a phone screen, and `nearest` would show its end.
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start' });
    unmount();

    show({ variant: 'returned' });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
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
    ['waiting', request.upload, 'onUploadNow'],
    ['waiting', request.showSteps, 'onShowSteps'],
    ['returned', request.showSteps, 'onShowSteps'],
    ['returned', request.hide, 'onHide'],
  ] as const)('%s: "%s" does what it says', async (variant, name, handler) => {
    show({ variant });
    await userEvent.click(button(name));
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });
});
