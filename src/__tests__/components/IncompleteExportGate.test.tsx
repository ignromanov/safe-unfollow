import 'fake-indexeddb/auto';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '@/__tests__/test-utils';
import { initRealI18n } from '@/__tests__/utils/real-i18n';
import resultsEN from '@/locales/en/results.json';

vi.unmock('react-i18next');
vi.mock('@/lib/stats/incomplete-export-events', () => ({ trackIncompleteExport: vi.fn() }));

import { IncompleteExportGate } from '@/components/IncompleteExportGate';
import { clearIndexedDBCache } from '@/lib/indexeddb/clear-cache';
import { dbCache } from '@/lib/indexeddb/indexeddb-cache';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { trackIncompleteExport } from '@/lib/stats/incomplete-export-events';

const copy = resultsEN.caveat.truncated.notice;
const HASH = 'gate-hash';

const store = (incompleteNotice?: 'pending' | 'dismissed') =>
  indexedDBService.saveFileMetadata({
    fileHash: HASH,
    fileName: 'export.zip',
    fileSize: 1,
    uploadDate: new Date(),
    accountCount: 1,
    lastAccessed: Date.now(),
    version: 2,
    accountsComplete: true,
    dateZones: {},
    truncatedRelationshipFile: 'followers',
    ...(incompleteNotice ? { incompleteNotice } : {}),
  });

const show = (path = '/results') =>
  renderWithRouter(
    <IncompleteExportGate fileHash={HASH} fallback={<p>reading</p>}>
      <p>results</p>
    </IncompleteExportGate>,
    { initialEntries: [path] }
  );

beforeAll(initRealI18n);
beforeEach(async () => {
  vi.clearAllMocks();
  await indexedDBService.clearFile(HASH);
});
afterEach(() => vi.restoreAllMocks());

describe('IncompleteExportGate', () => {
  it('shows the notice in place of the results and puts focus on its title', async () => {
    await store('pending');
    show();

    expect(screen.getByText('reading')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: copy.title })).toHaveFocus();
    expect(screen.getByText(copy.body)).toBeInTheDocument();
    expect(screen.getByText(copy.complete)).toBeInTheDocument();
    expect(screen.queryByText('results')).not.toBeInTheDocument();
    expect(trackIncompleteExport).toHaveBeenCalledExactlyOnceWith('view');
  });

  it.each([
    ['/results', '/upload?step=dateRange'],
    ['/ar/cleanup', '/ar/upload?step=dateRange'],
  ])('from %s leads to the date-range step of the guide', async (path, href) => {
    await store('pending');
    show(path);
    const link = await screen.findByRole('link', { name: copy.guide });

    expect(link).toHaveAttribute('href', href);
    await userEvent.click(link);
    expect(trackIncompleteExport).toHaveBeenLastCalledWith('guide');
    expect((await indexedDBService.getFileMetadata(HASH))?.incompleteNotice).toBe('pending');
  });

  it('opens the results on request and keeps the answer, also through a cache hit', async () => {
    await store('pending');
    const { unmount } = show();
    await userEvent.click(await screen.findByRole('button', { name: copy.open }));

    expect(screen.getByText('results')).toBeInTheDocument();
    expect(trackIncompleteExport).toHaveBeenLastCalledWith('open_anyway');
    await waitFor(async () =>
      expect((await indexedDBService.getFileMetadata(HASH))?.incompleteNotice).toBe('dismissed')
    );
    unmount();

    expect(await dbCache.get(HASH)).not.toBeNull();
    show();
    expect(await screen.findByText('results')).toBeInTheDocument();
    expect(screen.queryByText(copy.title)).not.toBeInTheDocument();
  });

  it('loses the answer with the file on "Clear data", and a late answer does not bring it back', async () => {
    await store('dismissed');
    const db = await indexedDBService.init();
    const raw = () =>
      new Promise(resolve => {
        const request = db.transaction('files').objectStore('files').get(HASH);
        request.onsuccess = () => resolve(request.result);
      });
    expect(await raw()).toMatchObject({ incompleteNotice: 'dismissed' });

    await clearIndexedDBCache();
    await indexedDBService.dismissIncompleteNotice(HASH);

    expect(await raw()).toBeUndefined();
  });

  it('asks again after a cache hit when there was no answer', async () => {
    await store('pending');
    expect(await dbCache.get(HASH)).not.toBeNull();
    show();

    expect(await screen.findByText(copy.title)).toBeInTheDocument();
  });

  it('shows no notice for a short file stored before the notice existed', async () => {
    await store();
    show();

    expect(await screen.findByText('results')).toBeInTheDocument();
    expect(trackIncompleteExport).not.toHaveBeenCalled();
  });

  it('opens the results when the record cannot be read, or the answer cannot be saved', async () => {
    const read = vi.spyOn(indexedDBService, 'getFileMetadata').mockRejectedValue(new Error('x'));
    const { unmount } = show();
    expect(await screen.findByText('results')).toBeInTheDocument();
    unmount();
    read.mockRestore();

    await store('pending');
    vi.spyOn(indexedDBService, 'dismissIncompleteNotice').mockRejectedValue(new Error('x'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: copy.open }));
    expect(screen.getByText('results')).toBeInTheDocument();
  });
});
