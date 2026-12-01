import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountBadges } from '@/core/types';

/**
 * v1.8 · 11 · выбор формата: the free file is ten rows in whichever format the reader picks
 * (Review Focus 5). HTML picks its ten inside the report builder (html-privacy-gate.test.ts);
 * CSV and JSON have no sections to count, so their ten are the head of the full file.
 */

const { getAccountsByRange, getFileMetadata } = vi.hoisted(() => ({
  getAccountsByRange: vi.fn(),
  getFileMetadata: vi.fn(),
}));

vi.mock('@/lib/indexeddb/indexeddb-service', () => ({
  indexedDBService: { getAccountsByRange, getFileMetadata },
}));

const { buildExportCsv } = await import('@/lib/export/csv');
const { buildExportJson } = await import('@/lib/export/json');
const { limitExportView } = await import('@/lib/export/data');
const { FREE_EXPORT_ROWS, PAYWALL_MIN_ROWS } = await import('@/lib/export/free-tier');

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** A file whose account at index i is named user<i>. */
function serveRange(_hash: string, start: number, end: number): AccountBadges[] {
  return Array.from({ length: end - start }, (_, i) => ({
    username: `user${start + i}`,
    badges: {},
  }));
}

describe('limitExportView', () => {
  it('leaves the view alone without a limit', () => {
    const indices = [5, 1, 3];
    expect(limitExportView(indices, 100, null)).toEqual({ indices, totalCount: 100 });
    expect(limitExportView(null, 100, null)).toEqual({ indices: null, totalCount: 100 });
  });

  it('keeps the first rows of "all accounts"', () => {
    expect(limitExportView(null, 1000, 10)).toEqual({ indices: null, totalCount: 10 });
    expect(limitExportView(null, 4, 10)).toEqual({ indices: null, totalCount: 4 });
  });

  // The full file is written in ascending index order (iterateAccountsForExport sorts), so the
  // sample is its head only if the smallest indices are kept, whatever order they arrived in.
  it('keeps the smallest indices of a filtered view, in file order', () => {
    expect(limitExportView([90, 7, 42, 3, 15], 100, 3)).toEqual({
      indices: [3, 7, 15],
      totalCount: 100,
    });
  });

  it('does not reorder the caller’s array', () => {
    const indices = [9, 2, 5];
    limitExportView(indices, 10, 2);
    expect(indices).toEqual([9, 2, 5]);
  });
});

describe('free sample in CSV and JSON (Review Focus 5)', () => {
  beforeEach(() => {
    getAccountsByRange.mockReset();
    getFileMetadata.mockReset();
    getFileMetadata.mockResolvedValue(null);
    getAccountsByRange.mockImplementation(serveRange);
  });

  it('writes exactly ten data rows under the CSV header', async () => {
    const text = await readBlobText(
      await buildExportCsv('h', null, 1000, undefined, FREE_EXPORT_ROWS)
    );
    const [header, ...rows] = text.trim().split('\n');

    expect(header).toMatch(/^username,href,/);
    expect(rows).toHaveLength(FREE_EXPORT_ROWS);
    expect(rows[0]).toMatch(/^user0,/);
    expect(rows.at(-1)).toMatch(/^user9,/);
  });

  it('writes a JSON array of exactly ten accounts', async () => {
    const text = await readBlobText(
      await buildExportJson('h', null, 1000, undefined, FREE_EXPORT_ROWS)
    );
    const rows = JSON.parse(text) as Array<{ username: string }>;

    expect(rows).toHaveLength(FREE_EXPORT_ROWS);
    expect(rows.map(r => r.username)).toEqual(Array.from({ length: 10 }, (_, i) => `user${i}`));
  });

  it('takes the sample from the filtered view, not from the dataset', async () => {
    const view = Array.from({ length: 50 }, (_, i) => 500 + i * 2);
    const text = await readBlobText(
      await buildExportCsv('h', view, 5000, undefined, FREE_EXPORT_ROWS)
    );
    const rows = text.trim().split('\n').slice(1);

    expect(rows.map(r => r.split(',')[0])).toEqual(
      Array.from({ length: 10 }, (_, i) => `user${500 + i * 2}`)
    );
  });

  it('reports progress against the sample, not the whole view', async () => {
    const onProgress = vi.fn();
    await buildExportJson('h', null, 1000, onProgress, FREE_EXPORT_ROWS);
    expect(onProgress).toHaveBeenLastCalledWith({ processed: 10, total: 10 });
  });

  it.each(['csv', 'json'] as const)('writes every row of a %s view with no limit', async format => {
    const build = format === 'csv' ? buildExportCsv : buildExportJson;
    const text = await readBlobText(await build('h', null, PAYWALL_MIN_ROWS - 1, undefined, null));
    const count =
      format === 'csv'
        ? text.trim().split('\n').length - 1
        : (JSON.parse(text) as unknown[]).length;
    expect(count).toBe(PAYWALL_MIN_ROWS - 1);
  });
});
