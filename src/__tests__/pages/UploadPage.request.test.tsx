import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import uploadEN from '@/locales/en/upload.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

// The real page, zone, dialogs and router: this file is about how they are joined. It is not
// UploadPage.test.tsx because that file mocks the guide to throw.
vi.mock('react-i18next', () => createI18nMock({ ...wizardEN, ...uploadEN }));
vi.mock('@/lib/analytics', () => ({
  analytics: {
    diagnosticErrorView: vi.fn(),
    linkClick: vi.fn(),
    guideOpen: vi.fn(),
    guideRequested: vi.fn(),
    uploadLinkSend: vi.fn(),
  },
}));
vi.mock('@/hooks/useIsTouchDevice', () => ({ useIsTouchDevice: () => true }));
vi.mock('@/lib/share-link', () => ({ shareUploadLink: vi.fn().mockResolvedValue('shared') }));
const upload = vi.hoisted(() => ({ parseWarnings: [] as unknown[], status: 'idle' }));
vi.mock('@/hooks/useInstagramData', () => ({
  useInstagramData: () => ({
    uploadState: { status: upload.status, error: null, fileName: null },
    handleZipUpload: vi.fn(),
    handleClearData: vi.fn(),
    parseWarnings: upload.parseWarnings,
  }),
}));

import { analytics } from '@/lib/analytics';
import { forgetRequest, hasRequest, rememberRequest, setAsked } from '@/lib/export-request';
import { shareUploadLink } from '@/lib/share-link';
import { RETURNS_BACK } from '@/lib/guide-return';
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
// The guide is a lazy chunk: the first test pays for loading it, and a busy CI runner needs over a second.
const theGuide = () => screen.findByRole('dialog', { name: guide.title }, { timeout: 4000 });
const theQuestion = () => screen.findByRole('dialog', { name: question.title });
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
// Scoped to the guide: until it opens, the page behind it has links with the same name.
const openInstagram = async () =>
  userEvent.click(
    within(await theGuide()).getByRole('link', { name: new RegExp(guide.openInstagram) })
  );

describe('UploadPage: after the reader asks Instagram for the file', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    upload.parseWarnings = [];
    upload.status = 'idle';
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

  it('"Yes" after a failed upload replaces the error with the waiting block', async () => {
    upload.parseWarnings = [{ code: 'NO_DATA_FILES', message: 'No files', severity: 'error' }];
    setAsked(true);
    at('/upload');
    const { title } = uploadEN.diagnostic.errors.NO_DATA_FILES;
    expect(await screen.findByText(title)).toBeInTheDocument();
    await press(question.confirm);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(screen.queryByText(title)).toBeNull();
  });

  // The browser puts the old scroll position back when the guide's history entry is popped, so
  // a scroll made before that is lost.
  it('scrolls to the block only after the guide has closed', async () => {
    const addresses: Array<string | null> = [];
    Element.prototype.scrollIntoView = vi.fn(() => void addresses.push(address()));
    at('/upload');
    await press(uploadEN.panel.noFile);
    await press(guide.alreadyRequested);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(addresses).toEqual(['/upload']);
  });

  it('scrolls to the block again when it is already on the page', async () => {
    at('/upload?step=8');
    await screen.findByText(request.title);
    await press(request.showSteps);
    await press(guide.alreadyRequested);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(2));
  });

  it('shows a returner the way to the file, and "Show the steps again" opens the guide', async () => {
    rememberRequest();
    at('/upload');
    expect(await screen.findByText(request.titleReturned)).toBeInTheDocument();
    await press(request.showSteps);
    expect(await theGuide()).toBeInTheDocument();
    expect(analytics.guideOpen).toHaveBeenCalledExactlyOnceWith('waiting', undefined);
  });

  // "Clear Data" sits in the header, outside this page, and may be pressed while it is open.
  it('takes the block and the question away when the record is erased elsewhere', async () => {
    rememberRequest();
    setAsked(true);
    at('/upload');
    expect(await theQuestion()).toBeInTheDocument();
    expect(screen.getByText(request.titleReturned)).toBeInTheDocument();
    act(() => forgetRequest());
    expect(screen.queryByText(request.titleReturned)).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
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

/** GH#327: the notice on /results sends the reader to the guide while their short file is open. */
describe('UploadPage: asking for a new file with one already open', () => {
  let back: () => void;
  function BackButton() {
    const navigate = useNavigate();
    back = () => navigate(-1);
    return null;
  }

  function fromNotice(entries: Parameters<typeof MemoryRouter>[0]['initialEntries']) {
    render(
      <MemoryRouter
        initialEntries={entries}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Address />
        <BackButton />
        <Routes>
          <Route path="/upload" element={<UploadPage />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    );
  }
  const NOTICE_LINK = { pathname: '/upload', search: '?step=dateRange', state: RETURNS_BACK };
  const isAt = (path: string) => waitFor(() => expect(address()).toBe(path));

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    upload.parseWarnings = [];
    upload.status = 'success';
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('keeps the question, then the waiting block, on the page', async () => {
    fromNotice(['/results', NOTICE_LINK]);
    await openInstagram();
    expect(await theQuestion()).toBeInTheDocument();
    await press(question.confirm);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(address()).toBe('/upload');
  });

  it('keeps the waiting block after "I already requested the file"', async () => {
    fromNotice(['/results', NOTICE_LINK]);
    await press(guide.alreadyRequested);
    expect(await screen.findByText(request.title)).toBeInTheDocument();
    expect(address()).toBe('/upload');
  });

  it('reopens the guide on "Not yet"', async () => {
    fromNotice(['/results', NOTICE_LINK]);
    await openInstagram();
    await theQuestion();
    await press(question.notYet);
    expect(await theGuide()).toBeInTheDocument();
    expect(address()).toBe('/upload?guide=1');
  });

  it('returns to the open file when the question is closed', async () => {
    fromNotice(['/results', NOTICE_LINK]);
    await openInstagram();
    await theQuestion();
    await userEvent.keyboard('{Escape}');
    await isAt('/results');
  });

  it('lets a reader who asked come back later and upload', async () => {
    rememberRequest();
    fromNotice(['/upload']);
    expect(await screen.findByText(request.titleReturned)).toBeInTheDocument();
    expect(address()).toBe('/upload');
    // A finished read erases the record.
    act(() => forgetRequest());
    await isAt('/results');
  });

  it('sends a reader with no request straight to the open file', async () => {
    fromNotice(['/', '/upload']);
    await isAt('/results');
  });

  it('steps back to the page the notice stood on, with no second copy of it', async () => {
    fromNotice(['/', '/cleanup', NOTICE_LINK]);
    await theGuide();
    await userEvent.keyboard('{Escape}');
    await isAt('/cleanup');
    act(() => back());
    await isAt('/');
  });
});
