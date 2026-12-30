import { beforeEach, describe, expect, it } from 'vitest';

import {
  forgetReturn,
  peekReturn,
  readCleanupList,
  rememberReturn,
  writeCleanupList,
} from '@/lib/cleanup/open-list';
import { clearCleanupStorageFlags } from '@/lib/cleanup/storage-keys';

const KEY = 'su-cleanup-list';

describe('the open cleanup list', () => {
  beforeEach(() => {
    sessionStorage.clear();
    forgetReturn();
  });

  it('keeps the id for the tab, and nothing for the whole list', () => {
    writeCleanupList('pendingOver1y');
    expect(sessionStorage.getItem(KEY)).toBe('pendingOver1y');
    expect(readCleanupList()).toBe('pendingOver1y');
    writeCleanupList(null);
    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(readCleanupList()).toBeNull();
  });

  it('drops an id it does not know', () => {
    sessionStorage.setItem(KEY, 'x');
    expect(readCleanupList()).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('clears with the rest of the cleanup flags', () => {
    writeCleanupList('closeNotBack');
    clearCleanupStorageFlags();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('does not bring a list back for another file', () => {
    rememberReturn('a', 'followedOver5y');
    expect(peekReturn('b')).toBeNull();
    expect(peekReturn('a')).toBe('followedOver5y');
    forgetReturn();
    expect(peekReturn('a')).toBeNull();
  });
});
