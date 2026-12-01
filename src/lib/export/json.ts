/**
 * JSON export builder — respects active filters/search and accumulates one
 * string per chunk (not per row), so a 1M-row export never holds a second
 * full copy of the output in memory.
 */

import type { BadgeKey, BadgeMap } from '@/core/types';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { getExportRowCount, iterateAccountsForExport, limitExportView } from './data';
import { exportDates } from './dates';
import type { ExportProgressCallback } from './types';

// `badges` stays presence-only (plan D3): dates leave through `dates`, never here.
function toPresenceFlags(badges: BadgeMap): Partial<Record<BadgeKey, true>> {
  const flags: Partial<Record<BadgeKey, true>> = {};
  for (const key of Object.keys(badges) as BadgeKey[]) {
    if (badges[key]) flags[key] = true;
  }
  return flags;
}

/**
 * Builds a JSON Blob for the given (already filtered) account indices.
 * `indices === null` means "export all accounts". `sampleLimit` keeps only the head of
 * the file — the free sample (v1.8 · 11 · выбор формата).
 */
export async function buildExportJson(
  fileHash: string,
  allIndices: number[] | null,
  allCount: number,
  onProgress?: ExportProgressCallback,
  sampleLimit: number | null = null
): Promise<Blob> {
  const { indices, totalCount } = limitExportView(allIndices, allCount, sampleLimit);
  // One Blob part per chunk. Blob accepts the parts array directly, so the
  // output is never materialized as a single joined string.
  const parts: string[] = ['['];
  const total = getExportRowCount(indices, totalCount);
  let processed = 0;
  let isFirst = true;
  // Absent on a file stored before #288: such a file has no displayable date.
  const zones = (await indexedDBService.getFileMetadata(fileHash))?.dateZones ?? null;

  for await (const chunk of iterateAccountsForExport(fileHash, indices, totalCount)) {
    let buffer = '';
    for (const { account } of chunk) {
      const entry = JSON.stringify({
        username: account.username,
        href: `https://instagram.com/${account.username}`,
        badges: toPresenceFlags(account.badges),
        dates: exportDates(account.badges, zones),
      });
      buffer += isFirst ? entry : `,${entry}`;
      isFirst = false;
    }
    if (buffer) parts.push(buffer);

    processed += chunk.length;
    onProgress?.({ processed, total });
  }

  parts.push(']');
  return new Blob(parts, { type: 'application/json;charset=utf-8' });
}
