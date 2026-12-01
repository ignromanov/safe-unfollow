/**
 * Tests for Export Worker API
 *
 * Tests exportWorkerApi directly (unit tests), mirroring filter-worker.test.ts.
 * The API object is exported so it can be exercised without Comlink overhead.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildExportCsv } from '@/lib/export/csv';
import { buildExportHtml } from '@/lib/export/html';
import { buildExportJson } from '@/lib/export/json';
import { makeReport } from '../utils/report-context-fixture';
import type { ExportRequest } from '@/lib/export/types';

vi.mock('@/lib/export/csv', () => ({ buildExportCsv: vi.fn() }));
vi.mock('@/lib/export/json', () => ({ buildExportJson: vi.fn() }));
vi.mock('@/lib/export/html', () => ({ buildExportHtml: vi.fn() }));

import { exportWorkerApi } from '@/workers/export-worker';

const csvBlob = new Blob(['csv'], { type: 'text/csv;charset=utf-8' });
const jsonBlob = new Blob(['[]'], { type: 'application/json;charset=utf-8' });

describe('export-worker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(buildExportCsv).mockResolvedValue(csvBlob);
    vi.mocked(buildExportJson).mockResolvedValue(jsonBlob);
  });

  it('should build a CSV blob for the csv format', async () => {
    const result = await exportWorkerApi.buildExport(
      { format: 'csv', sampleLimit: null },
      'hash1',
      null,
      100
    );

    expect(result).toBe(csvBlob);
    expect(buildExportCsv).toHaveBeenCalledWith('hash1', null, 100, undefined, null);
    expect(buildExportJson).not.toHaveBeenCalled();
  });

  it('should build a JSON blob for the json format', async () => {
    const result = await exportWorkerApi.buildExport(
      { format: 'json', sampleLimit: 10 },
      'hash1',
      [1, 2],
      100
    );

    expect(result).toBe(jsonBlob);
    // The free sample's limit reaches the builder (v1.8 · 11).
    expect(buildExportJson).toHaveBeenCalledWith('hash1', [1, 2], 100, undefined, 10);
    expect(buildExportCsv).not.toHaveBeenCalled();
  });

  it('should build an HTML blob for the html format, passing the report through', async () => {
    const htmlBlob = new Blob(['<html>'], { type: 'text/html;charset=utf-8' });
    vi.mocked(buildExportHtml).mockResolvedValue(htmlBlob);
    const report = makeReport();

    const result = await exportWorkerApi.buildExport({ format: 'html', report }, 'hash1', [3], 100);

    expect(result).toBe(htmlBlob);
    expect(buildExportHtml).toHaveBeenCalledWith('hash1', [3], 100, report, undefined);
    expect(buildExportCsv).not.toHaveBeenCalled();
    expect(buildExportJson).not.toHaveBeenCalled();
  });

  it('should forward the progress callback to the builder', async () => {
    const onProgress = vi.fn();
    vi.mocked(buildExportCsv).mockImplementation(async (_hash, _indices, _total, cb) => {
      cb?.({ processed: 500, total: 1000 });
      return csvBlob;
    });

    await exportWorkerApi.buildExport(
      { format: 'csv', sampleLimit: null },
      'hash1',
      null,
      1000,
      onProgress
    );

    expect(onProgress).toHaveBeenCalledWith({ processed: 500, total: 1000 });
  });

  it('should throw on a format it does not know instead of building another', async () => {
    await expect(
      exportWorkerApi.buildExport({ format: 'xml' } as unknown as ExportRequest, 'h', null, 0)
    ).rejects.toThrow('Unhandled export format: xml');
  });
});
