import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * velum-cdpo, 2026-12-01 (decision …-a-delete-that-can-fail-must-say-so-and-free-sample-format-needs-no-amendment):
 * `export_format` on free_export_download and export_format_select is admitted as a closed,
 * typed enum — never a file name or a free string. Tests are not type-checked here (GH#70), so
 * the types are pinned by reading the source: the union itself, and both emitters' parameters.
 */
const src = (path: string) => readFileSync(resolve(__dirname, '../../../', path), 'utf8');

describe('export_format stays a closed enum', () => {
  it('has exactly three formats', () => {
    expect(src('lib/export/types.ts')).toMatch(
      /export type ExportFormat = 'csv' \| 'json' \| 'html';/
    );
  });

  it('types free_export_download by that union', () => {
    expect(src('lib/stats/events.ts')).toMatch(
      /import type \{ ExportFormat as ExportFileFormat \} from '@\/lib\/export\/types';/
    );
    expect(src('lib/stats/events.ts')).toMatch(
      /freeExportDownload: \(capped: boolean, exportFormat: ExportFileFormat\) =>/
    );
  });

  it('types export_format_select by that union', () => {
    expect(src('lib/stats/pro-events.ts')).toMatch(
      /import type \{ ExportFormat as ExportFileFormat \} from '@\/lib\/export\/types';/
    );
    expect(src('lib/stats/pro-events.ts')).toMatch(
      /exportFormatSelect: \(format: ExportFileFormat, unlocked: boolean\) =>/
    );
  });
});
