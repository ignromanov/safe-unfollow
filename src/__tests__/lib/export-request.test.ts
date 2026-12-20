import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ASKED_KEY,
  REQUEST_TTL_MS,
  REQUESTED_AT_KEY,
  forgetRequest,
  hasRequest,
  rememberRequest,
  setAsked,
  wasAsked,
} from '@/lib/export-request';

const T = 1_800_000_000_000;

describe('export request record', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => vi.restoreAllMocks());

  it('remembers a request for four days', () => {
    rememberRequest(T);
    expect(hasRequest(T + REQUEST_TTL_MS - 1)).toBe(true);
    expect(hasRequest(T + REQUEST_TTL_MS)).toBe(false);
    expect(localStorage.getItem(REQUESTED_AT_KEY)).toBeNull();
  });

  it.each(['', 'abc', 'NaN', String(T + 60_000)])('drops a broken or future value %j', raw => {
    localStorage.setItem(REQUESTED_AT_KEY, raw);
    expect(hasRequest(T)).toBe(false);
    expect(localStorage.getItem(REQUESTED_AT_KEY)).toBeNull();
  });

  it('keeps the open question in this tab only', () => {
    setAsked(true);
    expect(wasAsked()).toBe(true);
    expect(localStorage.getItem(ASKED_KEY)).toBeNull();
    setAsked(false);
    expect(wasAsked()).toBe(false);
  });

  it('never asks about a file that has already been read', () => {
    rememberRequest(T);
    setAsked(true);
    forgetRequest();
    expect(hasRequest(T)).toBe(false);
    expect(wasAsked()).toBe(false);
  });

  it('survives blocked storage', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(() => {
      rememberRequest(T);
      setAsked(true);
      forgetRequest();
    }).not.toThrow();
    expect(hasRequest(T)).toBe(false);
    expect(wasAsked()).toBe(false);
  });
});
