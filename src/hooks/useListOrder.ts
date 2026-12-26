import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DateZones } from '@/core/types';
import type { ListStatus } from '@/hooks/useAccountFiltering';
import type { DateOrder, RowDateBadge } from '@/lib/filtering/date-sort';
import { logger } from '@/lib/logger';
import { filterTelemetry } from '@/lib/stats/filter-step-events';

/** `az` is the order the accounts are stored in. */
export type ListOrder = 'az' | 'za' | DateOrder;

interface SortedByDate {
  indices: number[];
  /** How many of them have a date. They come first. */
  dated: number;
}

/** What sorts by date: the filter worker, or the engine that stands in for it. */
export interface DateOrderEngine {
  hasDates: (indices: number[] | null) => Promise<boolean>;
  sortByDate: (
    indices: number[] | null,
    order: DateOrder,
    by?: RowDateBadge | null
  ) => Promise<SortedByDate>;
}

export interface UseListOrderOptions {
  fileHash: string;
  /** The open list A to Z; null means every account in the file. */
  indices: number[] | null;
  totalCount: number;
  listStatus: ListStatus;
  /** The file's date zones; null while they are unknown or cannot be shown. */
  dateZones: DateZones | null;
  /** The date the open list is built on, when its rows show that one. */
  dateBadge?: RowDateBadge | null;
  /** Absent until an engine is up. */
  engine: DateOrderEngine | null | undefined;
  /** Whether this page has date orders at all (the sample does not). */
  datesOffered: boolean;
  /** Whether the reader may use them (Pro). */
  datesAllowed: boolean;
}

export interface ListOrderState {
  /** The order the list is in, or is being put in. */
  order: ListOrder;
  /** The order the rows in `orderedIndices` are in. */
  rowsOrder: ListOrder;
  orderedIndices: number[] | null;
  /** `refreshing` while a ready list waits to be sorted; otherwise the status it was given. */
  listStatus: ListStatus;
  /** The list is being sorted, and the rows are those of the last list or order. */
  pending: boolean;
  /** A row of this list has a date, so sorting it by date means something. */
  hasDates: boolean;
  /** The rows are sorted by date, and some without one are at the end. */
  undatedAtEnd: boolean;
  choose: (order: ListOrder) => void;
}

interface Rows {
  order: ListOrder;
  indices: number[] | null;
}

const NO_DATES: SortedByDate = { indices: [], dated: 0 };

const isDateOrder = (order: ListOrder): order is DateOrder =>
  order === 'oldest' || order === 'newest';

function reversed(indices: number[] | null, totalCount: number): number[] {
  if (indices !== null) return [...indices].reverse();
  return Array.from({ length: totalCount }, (_, i) => totalCount - 1 - i);
}

/**
 * The answer to `ask`, or null while there is none. An answer is dropped with the question: a new
 * `ask` starts from null, and what the last one brings later is not read.
 */
function useAnswer<T>(ask: (() => Promise<T>) | null, onFailure: T): T | null {
  const [answer, setAnswer] = useState<{ ask: () => Promise<T>; value: T } | null>(null);

  useEffect(() => {
    if (!ask) return;
    let current = true;
    const settle = (value: T) => {
      if (current) setAnswer({ ask, value });
    };
    ask().then(settle, error => {
      logger.error('[useListOrder] The date engine failed:', error);
      settle(onFailure);
    });
    return () => {
      current = false;
      // It can hold a million positions.
      setAnswer(null);
    };
  }, [ask, onFailure]);

  return answer !== null && answer.ask === ask ? answer.value : null;
}

/**
 * The date of the list in `indices`. The reader's choice names the next one at once, while the
 * indices are still those of the last list, which must not be sorted again by a date not its own.
 */
function useBadgeOfIndices(dateBadge: RowDateBadge | null, listStatus: ListStatus) {
  const [held, setHeld] = useState(dateBadge);
  if (listStatus === 'refreshing') return held;
  if (held !== dateBadge) setHeld(dateBadge);
  return dateBadge;
}

/** What the engine says about the open list, and about it in `chosen` if that is an order by date. */
function useDates(
  {
    fileHash,
    indices,
    dateZones,
    engine,
    datesOffered,
    datesAllowed,
  }: Omit<UseListOrderOptions, 'totalCount' | 'listStatus' | 'dateBadge'>,
  dateBadge: RowDateBadge | null,
  answered: boolean,
  chosen: ListOrder
) {
  const fileHasDates = datesOffered && dateZones !== null && Object.keys(dateZones).length > 0;
  const dateOrder = fileHasDates && datesAllowed && isDateOrder(chosen) ? chosen : null;
  const dates = answered && fileHasDates && engine ? engine : null;

  // `fileHash` is a dependency of its own: "everyone" is null in every file.
  const askHasDates = useMemo(
    () => (dates && fileHash ? () => dates.hasDates(indices) : null),
    [dates, fileHash, indices]
  );
  const askSorted = useMemo(
    () =>
      dates && fileHash && dateOrder ? () => dates.sortByDate(indices, dateOrder, dateBadge) : null,
    [dates, fileHash, indices, dateOrder, dateBadge]
  );
  const hasDates = useAnswer(askHasDates, false) === true;
  const sorted = useAnswer(askSorted, NO_DATES);
  return { dateOrder, hasDates, sorted, pending: askSorted !== null && sorted === null };
}

/**
 * The order of the open list. The reader's choice lives in memory and holds from list to list; a
 * list where no row has a date is shown A to Z without forgetting it, and so is one whose sort
 * failed.
 */
export function useListOrder(options: UseListOrderOptions): ListOrderState {
  const { indices, totalCount, listStatus } = options;
  const [chosen, setChosen] = useState<ListOrder>('az');

  // Until there is an answer null indices are no list, and must not be sorted as every account.
  const answered = listStatus === 'ready' || listStatus === 'refreshing';
  const dateBadge = useBadgeOfIndices(options.dateBadge ?? null, listStatus);
  const { dateOrder, hasDates, sorted, pending } = useDates(options, dateBadge, answered, chosen);

  const rows = useMemo((): Rows => {
    if (chosen === 'za') return { order: 'za', indices: reversed(indices, totalCount) };
    if (dateOrder && sorted && sorted.dated > 0) {
      return { order: dateOrder, indices: sorted.indices };
    }
    return { order: 'az', indices };
  }, [chosen, dateOrder, sorted, indices, totalCount]);

  // While a sort runs, the rows on screen stay as they are.
  const [held, setHeld] = useState(rows);
  if (answered && !pending && held !== rows) setHeld(rows);
  const shown = pending ? held : rows;

  // Counted when the list is in the order the reader picked, so neither the A to Z a page opens
  // with nor a list that fell back to it is ever sent.
  const picked = useRef<ListOrder | null>(null);
  useEffect(() => {
    if (pending || picked.current === null) return;
    if (picked.current === rows.order) filterTelemetry.sort(rows.order);
    picked.current = null;
  }, [pending, rows.order, chosen]);

  const unsettled = pending || !answered;
  const order = unsettled && dateOrder !== null ? dateOrder : rows.order;
  const choose = useCallback(
    (next: ListOrder) => {
      if (next !== order) picked.current = next;
      setChosen(next);
    },
    [order]
  );

  return {
    order,
    rowsOrder: shown.order,
    orderedIndices: shown.indices,
    listStatus: pending && listStatus === 'ready' ? 'refreshing' : listStatus,
    pending,
    hasDates,
    undatedAtEnd:
      !pending &&
      isDateOrder(rows.order) &&
      sorted !== null &&
      sorted.dated < sorted.indices.length,
    choose,
  };
}
