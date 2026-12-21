import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  REQUESTED_AT_KEY,
  REQUESTED_CLASS,
  REQUEST_TTL_MS,
  hasRequest,
} from '@/lib/export-request';

/**
 * /upload is prerendered without storage, so its HTML cannot know whether the reader asked
 * Instagram for the file. The `su-export-flag` script in `<head>` reads the record before the
 * first paint and marks `<html>`, and CSS picks the panel's variant from that mark. Its rule is a
 * copy of `hasRequest()`, and two copies drift, so every fixture runs through both.
 */
const HTML = readFileSync(resolve(__dirname, '../..', 'index.html'), 'utf-8');

function inlineScriptById(html: string, id: string): string {
  const match = html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`));
  if (!match) throw new Error(`${id} script not found`);
  return match[1];
}

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);

const FIXTURES: Array<[string, string | null]> = [
  ['no record', null],
  ['asked an hour ago', String(NOW - 60 * 60 * 1000)],
  ['asked just inside the four days', String(NOW - REQUEST_TTL_MS + 1)],
  ['asked exactly four days ago', String(NOW - REQUEST_TTL_MS)],
  ['a record from the future (the clock was set back)', String(NOW + 60 * 1000)],
  ['a broken record', 'abc'],
];

const marked = () => document.documentElement.classList.contains(REQUESTED_CLASS);

describe('export-request flag in <head>', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
    document.documentElement.classList.remove(REQUESTED_CLASS);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.classList.remove(REQUESTED_CLASS);
  });

  it.each(FIXTURES)('%s: marks <html> exactly when hasRequest() is true', (_name, raw) => {
    if (raw !== null) localStorage.setItem(REQUESTED_AT_KEY, raw);
    new Function(inlineScriptById(HTML, 'su-export-flag'))();
    const expected = raw !== null && Number(raw) <= NOW && NOW - Number(raw) < REQUEST_TTL_MS;
    expect(marked()).toBe(expected);
    expect(hasRequest(NOW)).toBe(expected);
  });

  it('does not throw when storage throws, and leaves <html> unmarked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => new Function(inlineScriptById(HTML, 'su-export-flag'))()).not.toThrow();
    expect(marked()).toBe(false);
  });

  it('names the storage key, the class and the four days as the app does', () => {
    const script = inlineScriptById(HTML, 'su-export-flag');
    expect(script).toContain(`'${REQUESTED_AT_KEY}'`);
    expect(script).toContain(`'${REQUESTED_CLASS}'`);
    expect(script).toContain(String(REQUEST_TTL_MS));
  });
});
