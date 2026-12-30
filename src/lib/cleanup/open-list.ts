import { READY_MADE_LISTS, type ReadyMadeId } from '@/lib/results/ready-made';
import {
  CLEANUP_LIST_KEY,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from './storage-keys';

/** The list the queue of this tab goes through. `null`: the whole "Not following back". */
export function readCleanupList(): ReadyMadeId | null {
  const stored = readStorageItem(CLEANUP_LIST_KEY, 'sessionStorage');
  if (stored === null) return null;
  const known = READY_MADE_LISTS.find(list => list.id === stored);
  if (!known) removeStorageItem(CLEANUP_LIST_KEY, 'sessionStorage');
  return known?.id ?? null;
}

export function writeCleanupList(id: ReadyMadeId | null): void {
  if (id === null) removeStorageItem(CLEANUP_LIST_KEY, 'sessionStorage');
  else writeStorageItem(CLEANUP_LIST_KEY, id, 'sessionStorage');
}

// In memory only: a reload opens the parent list, as it does without a queue.
let returnTo: { fileHash: string; id: ReadyMadeId } | null = null;

/** The results open this list again when the reader comes back from its queue. */
export function rememberReturn(fileHash: string, id: ReadyMadeId | null): void {
  returnTo = id === null ? null : { fileHash, id };
}

export function peekReturn(fileHash: string): ReadyMadeId | null {
  return returnTo?.fileHash === fileHash ? returnTo.id : null;
}

export function forgetReturn(): void {
  returnTo = null;
}
