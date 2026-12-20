import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import uploadEN from '@/locales/en/upload.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

// The real page, zone, dialogs and router: this file is about how they are joined. It is not
// UploadPage.test.tsx because that file mocks the guide to throw.
vi.mock('react-i18next', () => createI18nMock({ ...wizardEN, ...uploadEN }));
vi.mock('@/lib/analytics', () => ({
  analytics: {
    linkClick: vi.fn(),
    guideOpen: vi.fn(),
    guideRequested: vi.fn(),
    uploadLinkSend: vi.fn(),
  },
}));
vi.mock('@/hooks/useIsTouchDevice', () => ({ useIsTouchDevice: () => true }));
vi.mock('@/lib/share-link', () => ({ shareUploadLink: vi.fn().mockResolvedValue('shared') }));
vi.mock('@/hooks/useInstagramData', () => ({
  useInstagramData: () => ({
    uploadState: { status: 'idle', error: null, fileName: null },
    handleZipUpload: vi.fn(),
    handleClearData: vi.fn(),
    parseWarnings: [],
  }),
}));

import { analytics } from '@/lib/analytics';
import { hasRequest, rememberRequest, setAsked } from '@/lib/export-request';
import { shareUploadLink } from '@/lib/share-link';
import { Component as UploadPage } from '@/pages/UploadPage';

const { guide } = wizardEN;
const { question, request } = uploadEN;

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

function at(entry: string) {
  render(
    <MemoryRouter
      initialEntries={[entry]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <UploadPage />
      <Address />
    </MemoryRouter>
  );
}

const address = () => screen.getByTestId('address').textContent;
const theGuide = () => screen.findByRole('dialog', { name: guide.title });
const theQuestion = () => screen.findByRole('dialog', { name: question.title });
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const openInstagram = async () =>
  userEvent.click(await screen.findByRole('link', { name: new RegExp(guide.openInstagram) }));

describe('UploadPage: after the reader asks Instagram for the file', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('puts the question under the page as soon as Instagram is tapped', async () => {
    at('/upload?guide=1');
    await openInstagram();
    expect(await theQuestion()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: guide.title })).toBeNull();
    expect(address()).toBe('/upload');
  });

  it('still asks after iOS has thrown the tab away', async () => {
    setAsked(true);
    at('/upload');
    expect(await theQuestion()).toBeInTheDocument();
  });

  it('never puts the question on top of the open guide', async () => {
    setAsked(true);
    at('/upload?guide=1');
    expect(await theGuide()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: question.title })).toBeNull();
  });

  it('a closed question changes nothing', async () => {
    at('/upload?guide=1');
    await openInstagram();
    await theQuestion();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(request.title)).toBeNull();
    expect(hasRequest()).toBe(false);
  });

  it('"Yes" starts the waiting block and the record', async () => {
    setAsked(true);
    at('/upload');
    await press(question.confirm);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasRequest()).toBe(true);
    expect(analytics.guideRequested).toHaveBeenCalledExactlyOnceWith('question');
  });

  it('"Not yet" goes back to the steps and records nothing', async () => {
    setAsked(true);
    at('/upload');
    await press(question.notYet);
    expect(await theGuide()).toBeInTheDocument();
    expect(analytics.guideOpen).toHaveBeenCalledExactlyOnceWith('question', undefined);
    expect(hasRequest()).toBe(false);
  });

  it('"I already requested the file" skips the question', async () => {
    at('/upload?guide=1');
    await press(guide.alreadyRequested);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasRequest()).toBe(true);
    expect(analytics.guideRequested).toHaveBeenCalledExactlyOnceWith('guide');
  });

  it('shows a returner the way to the file, and "Show the steps again" opens the guide', async () => {
    rememberRequest();
    at('/upload');
    expect(await screen.findByText(request.titleReturned)).toBeInTheDocument();
    await press(request.showSteps);
    expect(await theGuide()).toBeInTheDocument();
    expect(analytics.guideOpen).toHaveBeenCalledExactlyOnceWith('waiting', undefined);
  });

  it('?step=8 shows the waiting block, no dialog, and records nothing', async () => {
    at('/upload?step=8');
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasRequest()).toBe(false);
  });

  it('shares a clean localized address', async () => {
    at('/id/upload?utm_source=x&step=8');
    await press(request.sendLink);
    expect(shareUploadLink).toHaveBeenCalledExactlyOnceWith(
      'https://safeunfollow.app/id/upload',
      true
    );
  });
});
