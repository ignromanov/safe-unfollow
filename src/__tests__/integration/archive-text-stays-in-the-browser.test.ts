import 'fake-indexeddb/auto';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Nothing read from the archive, folder names included, may reach an event, the GitHub issue
 * draft or the copied error details (velum-cdpo, 2026-12-20). The event allowlist reads property
 * names, so it cannot see a value; this can.
 *
 * Real ZIP bytes, parser, upload hook and events; only the transport is replaced.
 */
const sent = vi.hoisted(() => [] as unknown[][]);
const send = vi.hoisted(
  () =>
    (...args: unknown[]) =>
      void sent.push(args)
);
vi.mock('@/lib/stats/queue', () => ({
  enqueueEvent: send,
  trackNavigating: send,
  flushEvents: () => {},
}));
vi.mock('@/lib/stats/core', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/stats/core')>()),
  trackEvent: send,
  trackBeacon: send,
}));

import { createDiagnosticError, mapWarningToDiagnosticCode } from '@/core/types';
import { useFileUpload } from '@/hooks/useFileUpload';
import { generateErrorDetails, generateGitHubIssueUrl } from '@/lib/errors/diagnostic-utils';
import { useAppStore } from '@/lib/store';

// No Worker: the hook would start the real one, and it outlives a test this short.
vi.stubGlobal('Worker', undefined);

const ROOT = 'instagram-owner_name-2026-12-20-AbCdEf/';
const DIR = 'connections/followers_and_following/';

const entry = (value: string) => ({
  title: '',
  media_list_data: [],
  string_list_data: [{ href: `https://www.instagram.com/${value}`, value, timestamp: 1 }],
});
const following = JSON.stringify({ relationships_following: [entry('friend_name')] });
const followers = JSON.stringify([entry('friend_name')]);

/** A Blob with a name, not a File: `vitest/file-mock.ts` replaces File with a string stub. */
async function zip(
  root: string,
  files: { following: string; followers: string },
  password?: string
): Promise<File> {
  const { TextReader, Uint8ArrayWriter, ZipWriter } =
    await import('@zip.js/zip.js/lib/zip-core-native.js');
  const writer = new ZipWriter(new Uint8ArrayWriter());
  const options = password ? { password } : {};
  await writer.add(`${root}${DIR}following.json`, new TextReader(files.following), options);
  await writer.add(`${root}${DIR}followers_1.json`, new TextReader(files.followers), options);
  return Object.assign(new Blob([await writer.close()]), { name: 'export.zip' }) as unknown as File;
}

const CASES: Array<[string, string, () => Promise<File>]> = [
  ['a password', 'ZIP_ENCRYPTED', () => zip(ROOT, { following, followers }, 'secret')],
  [
    'a broken followers file',
    'JSON_PARSE_ERROR',
    () => zip(ROOT, { following, followers: 'friend_name' }),
  ],
  // Not re-zipped: JSON.parse quotes the text it failed on.
  [
    'a broken file in an untouched export',
    'JSON_PARSE_ERROR',
    () => zip('', { following: 'friend_name', followers }),
  ],
  [
    'an unknown followers structure',
    'INVALID_FOLLOWERS_FORMAT',
    () => zip(ROOT, { following, followers: '{"friend_name":1}' }),
  ],
];

describe('text read from the archive', () => {
  beforeEach(() => {
    sent.length = 0;
    useAppStore.getState().clearData();
  });

  it.each(CASES)('stays in the browser: %s', async (_what, code, build) => {
    const file = await build();
    const { result } = renderHook(() => useFileUpload());
    await act(async () => {
      await result.current.handleZipUpload(file).catch(() => {});
    });

    const shown = useAppStore.getState().parseWarnings.find(w => w.severity === 'error');
    // The failure this case is about did happen, and it was reported.
    expect(shown?.code).toBe(code);
    expect(sent.map(([name]) => name)).toContainEqual(expect.stringMatching(/^upload_error_/));

    const error = createDiagnosticError(mapWarningToDiagnosticCode(code), shown?.message);
    const outgoing = [
      JSON.stringify(sent),
      decodeURIComponent(generateGitHubIssueUrl(error)),
      generateErrorDetails(error),
    ].join('\n');
    // JSON.parse cuts its quote at ten characters, so the names are matched by their start.
    expect(outgoing).not.toMatch(/owner_na|friend_na|instagram-/);
  });
});
