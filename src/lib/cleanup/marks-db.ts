export const MARKS_DATABASE = 'safeunfollow-marks-v1';
export const MARKS_STORE = 'marks';
const MARKS_DB_VERSION = 1;

/**
 * What the reader says they did. `unfollowed`, `removed` (removed them as a follower), `followed`
 * and `blocked` are Instagram actions the reader took themselves; `kept` and `gone` are decisions
 * about the row. Only `unfollowed` spends the daily pace (`quota.ts`).
 */
export type CleanupMarkState = 'unfollowed' | 'removed' | 'followed' | 'blocked' | 'kept' | 'gone';

/** Display and count order, shared by the list bar, the summary card and telemetry. */
export const CLEANUP_MARK_STATES: readonly CleanupMarkState[] = [
  'unfollowed',
  'removed',
  'followed',
  'blocked',
  'kept',
  'gone',
];

export interface CleanupMarkRecord {
  username: string;
  state: CleanupMarkState;
  updatedAt: number;
  dayKey: string;
}

/**
 * Normalizes an Instagram handle by trimming whitespace, stripping leading `@`,
 * and lowercasing so marks match `IndexedDBService`'s lowercase username column.
 */
export function normalizeHandle(username: string): string {
  return username.trim().replace(/^@+/, '').trim().toLowerCase();
}

/**
 * Formats an epoch millisecond timestamp as `YYYY-MM-DD` in the user's local
 * calendar timezone so daily unfollow quotas reset at local midnight.
 */
export function formatLocalDayKey(epochMs: number): string {
  const date = new Date(epochMs);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function waitTransactionComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Marks transaction aborted'));
  });
}

export class MarksDatabase {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<IDBDatabase> | null = null;

  private async open(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined' || !indexedDB) {
      this.close();
      return null;
    }
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(MARKS_DATABASE, MARKS_DB_VERSION);
      } catch (error) {
        this.initPromise = null;
        reject(error);
        return;
      }

      request.onerror = () => {
        this.initPromise = null;
        reject(request.error);
      };

      request.onblocked = () => {
        this.initPromise = null;
        reject(
          new Error('Marks database upgrade blocked: another tab holds an older connection open.')
        );
      };

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(MARKS_STORE)) {
          db.createObjectStore(MARKS_STORE, { keyPath: 'username' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          if (this.db === db) {
            this.db = null;
            this.initPromise = null;
          }
        };
        this.db = db;
        resolve(db);
      };
    });

    return this.initPromise;
  }

  async getAllMarks(): Promise<Map<string, CleanupMarkRecord>> {
    const db = await this.open();
    if (!db) return new Map();

    const records = await new Promise<CleanupMarkRecord[]>((resolve, reject) => {
      const tx = db.transaction(MARKS_STORE, 'readonly');
      const req = tx.objectStore(MARKS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as CleanupMarkRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error);
    });

    const map = new Map<string, CleanupMarkRecord>();
    for (const record of records) {
      map.set(record.username, record);
    }
    return map;
  }

  async putMark(
    username: string,
    state: CleanupMarkState,
    now: number = Date.now()
  ): Promise<CleanupMarkRecord> {
    const normalized = normalizeHandle(username);
    const record: CleanupMarkRecord = {
      username: normalized,
      state,
      updatedAt: now,
      dayKey: formatLocalDayKey(now),
    };
    if (!normalized) return record;

    const db = await this.open();
    if (!db) return record;

    const tx = db.transaction(MARKS_STORE, 'readwrite');
    tx.objectStore(MARKS_STORE).put(record);
    await waitTransactionComplete(tx);
    return record;
  }

  async deleteMark(username: string): Promise<void> {
    const normalized = normalizeHandle(username);
    if (!normalized) return;

    const db = await this.open();
    if (!db) return;

    const tx = db.transaction(MARKS_STORE, 'readwrite');
    tx.objectStore(MARKS_STORE).delete(normalized);
    await waitTransactionComplete(tx);
  }

  async clearAllMarks(): Promise<void> {
    const db = await this.open();
    if (!db) return;

    const tx = db.transaction(MARKS_STORE, 'readwrite');
    tx.objectStore(MARKS_STORE).clear();
    await waitTransactionComplete(tx);
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this.initPromise = null;
  }
}

export const marksDB = new MarksDatabase();
