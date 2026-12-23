import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The real page, hook, dialog and router. The dialog's own tests close it by a prop, so they
 * cannot see that a Back never runs `close()`, nor that the hook has already reset `source` to
 * 'url' by the render in which the guide is closed.
 */
vi.mock('@/lib/stats/guide-events', () => ({ guideTelemetry: { close: vi.fn() } }));

vi.mock('@/components/UploadZone', () => ({
  UploadZone: ({ onOpenWizard }: { onOpenWizard: () => void }) => (
    <button onClick={onOpenWizard}>zone</button>
  ),
}));

vi.mock('@/hooks/useInstagramData', () => ({
  useInstagramData: () => ({
    uploadState: { status: 'idle', error: null, fileName: null },
    handleZipUpload: vi.fn(() => Promise.resolve()),
    handleClearData: vi.fn(),
    parseWarnings: [],
  }),
}));

import { guideTelemetry } from '@/lib/stats/guide-events';
import { Component as UploadPage } from '@/pages/UploadPage';

let navigate: NavigateFunction;

function BrowserButtons() {
  navigate = useNavigate();
  return null;
}

function start(initialEntries: string[]) {
  render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <BrowserButtons />
      <Routes>
        <Route path="/" element={<p>home</p>} />
        <Route path="/upload" element={<UploadPage />} />
      </Routes>
    </MemoryRouter>
  );
}

const back = () => act(async () => navigate(-1));

async function openFromZone() {
  await userEvent.click(screen.getByRole('button', { name: 'zone' }));
  await screen.findByRole('dialog');
}

const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const sent = () => vi.mocked(guideTelemetry.close).mock.calls.map(([source, via]) => [source, via]);

describe('UploadPage reports how the guide was closed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('by Back, under the source it was opened from', async () => {
    start(['/', '/upload']);
    await openFromZone();
    await back();
    await closed();
    expect(screen.getByRole('button', { name: 'zone' })).toBeInTheDocument();
    expect(sent()).toEqual([['zone', 'back']]);
  });

  it('by Escape, under the source it was opened from, and again for the next opening', async () => {
    start(['/', '/upload']);
    await openFromZone();
    await userEvent.keyboard('{Escape}');
    await closed();
    expect(sent()).toEqual([['zone', 'dismiss']]);

    await openFromZone();
    await back();
    await closed();
    expect(sent()).toEqual([
      ['zone', 'dismiss'],
      ['zone', 'back'],
    ]);
  });

  it('by Escape on a guide the address opened', async () => {
    start(['/upload?guide=1']);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await closed();
    expect(sent()).toEqual([['url', 'dismiss']]);
  });

  // The entry below belongs to another page, so this Back leaves /upload with the guide open.
  it('not at all when Back leaves the page', async () => {
    start(['/', '/upload?guide=1']);
    await screen.findByRole('dialog');
    await back();
    await screen.findByText('home');
    expect(sent()).toEqual([]);
  });
});
