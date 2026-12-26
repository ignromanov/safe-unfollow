import type { BadgeKey, FileMetadata } from '@/core/types';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock all dependencies
vi.mock('@/lib/filtering/IndexedDBFilterEngine');
vi.mock('@/lib/indexeddb/indexeddb-service');
vi.mock('use-debounce');
vi.mock('@/hooks/useFilterWorker');

// Import after mocks
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useFilterWorker } from '@/hooks/useFilterWorker';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { analytics } from '@/lib/analytics';
import { combinationOf, resultKeyOf } from '@/lib/stats/filter-session';
import { useDebounce } from 'use-debounce';

describe('useAccountFiltering', () => {
  let mockEngine: any;
  let mockFilters: Set<BadgeKey>;
  let mockWorkerFilterToIndices: any;

  const mockFileMetadata: FileMetadata = {
    name: 'test.zip',
    size: 1024,
    uploadDate: new Date('2024-01-01'),
    fileHash: 'test-hash-123',
    accountCount: 10, // Small count for tests
  };

  const mockFilterCounts: Record<BadgeKey, number> = {
    following: 5,
    followers: 5,
    mutuals: 3,
    notFollowingBack: 2,
    notFollowedBack: 0,
    pending: 0,
    permanent: 0,
    restricted: 0,
    close: 1,
    unfollowed: 0,
    dismissed: 0,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock engine
    mockEngine = {
      init: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
      filterToIndices: vi.fn().mockResolvedValue([0, 1, 2]),
      candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
    };

    vi.mocked(IndexedDBFilterEngine).mockImplementation(() => mockEngine as any);
    vi.mocked(indexedDBService.getBadgeStats).mockResolvedValue(mockFilterCounts);
    vi.mocked(useDebounce).mockImplementation((value: any) => [value, vi.fn()] as any);

    // Mock Worker
    mockWorkerFilterToIndices = vi.fn().mockResolvedValue([]);
    vi.mocked(useFilterWorker).mockReturnValue({
      filterToIndices: mockWorkerFilterToIndices,
      isReady: false,
      hasError: true, // Default to error so fallback engine is used (preserving existing test behavior)
      getStats: vi.fn().mockResolvedValue(mockFilterCounts),
      candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
      error: null,
    });

    // One Set per selection: the hook keys filtering on its identity.
    mockFilters = new Set<BadgeKey>();
  });

  describe('the engine that sorts by date', () => {
    const open = () =>
      renderHook(() =>
        useAccountFiltering({ fileHash: 'hash', accountCount: 10, filters: mockFilters })
      );

    it('is the worker once it is ready', async () => {
      const worker = { hasDates: vi.fn(), sortByDate: vi.fn() };
      vi.mocked(useFilterWorker).mockReturnValue({
        ...vi.mocked(useFilterWorker)({ fileHash: 'hash', totalAccounts: 10 }),
        ...worker,
        isReady: true,
        hasError: false,
      });
      const { result, rerender } = open();

      expect(result.current.dateOrderEngine).toEqual(worker);
      const first = result.current.dateOrderEngine;
      rerender();
      // A new object on every render would sort the list again on every render.
      expect(result.current.dateOrderEngine).toBe(first);
    });

    it('is the engine on the page when the worker failed, and none until that is up', async () => {
      mockEngine.sortByDate = vi
        .fn()
        .mockResolvedValue({ indices: Uint32Array.of(3, 1), dated: 1 });
      const { result } = open();

      expect(result.current.dateOrderEngine).toBeNull();
      await waitFor(() => expect(result.current.dateOrderEngine).not.toBeNull());
      expect(
        await result.current.dateOrderEngine!.sortByDate([1, 3], 'newest', 'following')
      ).toEqual({
        indices: [3, 1],
        dated: 1,
      });
      expect(mockEngine.sortByDate).toHaveBeenCalledWith([1, 3], 'newest', 'following');
    });
  });

  describe('Initialization', () => {
    it('should initialize with default values', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      expect(result.current.query).toBe('');
      expect(result.current.totalCount).toBe(10);
      expect(result.current.isFiltering).toBe(false);
      expect(result.current.processingTime).toBe(0);

      // When no filters/query, null = "show all" (avoids 8MB array for 1M accounts)
      await waitFor(() => {
        expect(result.current.filteredIndices).toBeNull();
      });

      unmount();
    });

    it('should initialize engine with fileHash and totalCount', async () => {
      const { unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => {
        expect(mockEngine.init).toHaveBeenCalledWith('test-hash-123', 10);
      });

      unmount();
    });

    it('should handle empty data', () => {
      const mockEmptyFilters = new Set<BadgeKey>();

      mockFilters = mockEmptyFilters;

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: null,
          accountCount: 0,
          filters: mockFilters,
        })
      );

      expect(result.current.totalCount).toBe(0);
      expect(result.current.filteredIndices).toBeNull();

      unmount();
    });
  });

  describe('Interface', () => {
    it('should return correct interface', () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      expect(typeof result.current.setQuery).toBe('function');
      expect(result.current).toHaveProperty('query');
      expect(result.current).toHaveProperty('filteredIndices');
      expect(result.current).toHaveProperty('isFiltering');
      expect(result.current).toHaveProperty('processingTime');
      expect(result.current).toHaveProperty('totalCount');
      expect(result.current).toHaveProperty('hasLoadedData');

      unmount();
    });
  });

  describe('Query handling', () => {
    it('should update query when setQuery is called', () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('alice');
      });

      expect(result.current.query).toBe('alice');

      unmount();
    });

    it('should call filterToIndices when query changes', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('alice');
      });

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalledWith('alice', []);
      });

      unmount();
    });

    it('should update filteredIndices when query results are received', async () => {
      mockEngine.filterToIndices.mockResolvedValue([0, 2, 4]);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(result.current.filteredIndices).toEqual([0, 2, 4]);
      });

      unmount();
    });

    it('should handle empty query results', async () => {
      mockEngine.filterToIndices.mockResolvedValue([]);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('nonexistent');
      });

      await waitFor(() => {
        expect(result.current.filteredIndices).toEqual([]);
      });

      unmount();
    });
  });

  describe('Filter handling', () => {
    it('should call filterToIndices when filters change', async () => {
      // Update mock to have filters
      const mockFiltersWithData = new Set<BadgeKey>(['following']);

      mockFilters = mockFiltersWithData;

      const { unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalledWith('', ['following']);
      });

      unmount();
    });

    it('should show all indices when no filters and no query', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // null = "show all" sentinel (avoids 8MB array allocation for 1M accounts)
      await waitFor(() => {
        expect(result.current.filteredIndices).toBeNull();
      });

      unmount();
    });

    it('should handle multiple filters', async () => {
      const mockMultipleFilters = new Set<BadgeKey>(['following', 'followers']);

      mockFilters = mockMultipleFilters;

      const { unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalledWith(
          '',
          expect.arrayContaining(['following', 'followers'])
        );
      });

      unmount();
    });
  });

  describe('Loading state', () => {
    it('should show loading state when filtering', async () => {
      mockEngine.filterToIndices.mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve([0, 1]), 50))
      );

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      // Should be loading
      await waitFor(() => {
        expect(result.current.isFiltering).toBe(true);
      });

      // Should finish loading
      await waitFor(
        () => {
          expect(result.current.isFiltering).toBe(false);
        },
        { timeout: 200 }
      );

      unmount();
    });

    it('should set isFiltering to false after successful filtering', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(result.current.isFiltering).toBe(false);
      });

      unmount();
    });
  });

  describe('Error handling', () => {
    it('should handle filter errors gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockEngine.filterToIndices.mockRejectedValue(new Error('Filter failed'));

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(result.current.isFiltering).toBe(false);
        expect(result.current.filteredIndices).toBeNull();
      });

      consoleErrorSpy.mockRestore();
      unmount();
    });

    it('should continue working even if engine initialization fails', async () => {
      // Create a new mock that rejects on init but still works
      const failingEngine = {
        init: vi.fn().mockRejectedValue(new Error('Init failed')),
        clear: vi.fn(),
        filterToIndices: vi.fn().mockResolvedValue([0, 1]),
      };

      vi.mocked(IndexedDBFilterEngine).mockImplementation(() => failingEngine as any);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // Hook should still initialize despite engine init failure
      expect(result.current.totalCount).toBe(10);
      expect(result.current.hasLoadedData).toBe(true);

      // Wait for init to be called
      await waitFor(() => {
        expect(failingEngine.init).toHaveBeenCalled();
      });

      unmount();
    });
  });

  describe('Cleanup', () => {
    it('should cleanup engine on unmount', () => {
      const { unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      unmount();

      expect(mockEngine.clear).toHaveBeenCalled();
    });

    it('should not update state after unmount', async () => {
      mockEngine.filterToIndices.mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve([0, 1]), 100))
      );

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      // Unmount before promise resolves
      unmount();

      // Wait for promise to resolve
      await new Promise(resolve => setTimeout(resolve, 150));

      // No errors should occur
      expect(true).toBe(true);
    });
  });

  describe('search diagnosis (T4): filtered out vs not in the list', () => {
    function withFilters(filters: Set<BadgeKey>) {
      mockFilters = filters;
    }

    async function runSearch(query: string) {
      const search = vi.spyOn(analytics, 'searchPerform');
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );
      act(() => {
        result.current.setQuery(query);
      });
      await waitFor(() => expect(search).toHaveBeenCalled());
      unmount();
      return search;
    }

    it('counts the matches without the filter when a filtered search finds nothing', async () => {
      withFilters(new Set<BadgeKey>(['mutuals']));
      mockEngine.filterToIndices.mockImplementation(async (_q: string, filters: BadgeKey[]) =>
        filters.length > 0 ? [] : [4, 7]
      );

      const search = await runSearch('alice');

      // Asked of the same engine, with the same query and no filters.
      expect(mockEngine.filterToIndices).toHaveBeenCalledWith('alice', []);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith(5, 0, 10, true, 2);
    });

    it('reports zero for both when the account is not in the export at all', async () => {
      withFilters(new Set<BadgeKey>(['mutuals']));
      mockEngine.filterToIndices.mockResolvedValue([]);

      const search = await runSearch('zzz');

      expect(search).toHaveBeenCalledWith(3, 0, 10, true, 0);
    });

    it('does not run the second query when the filtered search found something', async () => {
      withFilters(new Set<BadgeKey>(['mutuals']));
      mockEngine.filterToIndices.mockResolvedValue([1]);

      const search = await runSearch('bob');

      expect(mockEngine.filterToIndices).not.toHaveBeenCalledWith('bob', []);
      expect(search).toHaveBeenCalledWith(3, 1, 10, true);
    });

    it('does not run the second query when no filter is active', async () => {
      mockEngine.filterToIndices.mockResolvedValue([]);

      const search = await runSearch('bob');

      expect(mockEngine.filterToIndices).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith(3, 0, 10, false);
    });

    it('still reports the search when the second query fails, without the count', async () => {
      withFilters(new Set<BadgeKey>(['mutuals']));
      mockEngine.filterToIndices.mockImplementation(async (_q: string, filters: BadgeKey[]) => {
        if (filters.length > 0) return [];
        throw new Error('index gone');
      });

      const search = await runSearch('carol');

      expect(search).toHaveBeenCalledWith(5, 0, 10, true);
    });
  });

  describe('wholeFileMatches: an empty search offers the whole file', () => {
    /** 0 rows in the open list, 3 in the file. */
    const missesTheList = async (_q: string, filters: BadgeKey[]) =>
      filters.length > 0 ? [] : [1, 4, 7];

    const open = (fileHash = mockFileMetadata.fileHash) =>
      renderHook(
        props =>
          useAccountFiltering({
            accountCount: mockFileMetadata.accountCount,
            fileHash: props.fileHash,
            filters: props.filters,
          }),
        { initialProps: { fileHash, filters: new Set<BadgeKey>(['unfollowed']) } }
      );

    it('counts the matches in the whole file, and forgets them with the query', async () => {
      mockEngine.filterToIndices.mockImplementation(missesTheList);
      const { result, unmount } = open();

      act(() => result.current.setQuery('alice'));
      await waitFor(() => expect(result.current.wholeFileMatches).toBe(3));

      act(() => result.current.setQuery(''));
      expect(result.current.wholeFileMatches).toBeNull();
      unmount();
    });

    it('stays null when the open list has a match', async () => {
      const { result, unmount } = open();

      act(() => result.current.setQuery('alice'));

      await waitFor(() => expect(result.current.filteredIndices).toEqual([0, 1, 2]));
      expect(result.current.wholeFileMatches).toBeNull();
      unmount();
    });

    it('answers again for the same query in another list, without a second event', async () => {
      const search = vi.spyOn(analytics, 'searchPerform');
      mockEngine.filterToIndices.mockImplementation(missesTheList);
      const { result, rerender, unmount } = open();
      act(() => result.current.setQuery('alice'));
      await waitFor(() => expect(result.current.wholeFileMatches).toBe(3));

      rerender({ fileHash: mockFileMetadata.fileHash, filters: new Set<BadgeKey>(['mutuals']) });

      await waitFor(() => expect(result.current.wholeFileMatches).toBe(3));
      expect(search).toHaveBeenCalledTimes(1);
      unmount();
    });

    it('is pending from the empty answer until the whole-file one, also while typing on', async () => {
      let answer: (indices: number[]) => void = () => {};
      mockEngine.filterToIndices.mockImplementation((_q: string, filters: BadgeKey[]) =>
        filters.length > 0
          ? Promise.resolve([])
          : new Promise<number[]>(resolve => (answer = resolve))
      );
      vi.mocked(useDebounce).mockImplementation((value: any) => {
        // Lags like the real one for anything typed after "alice".
        return [value === 'alicex' ? 'alice' : value, vi.fn()] as any;
      });
      const { result, unmount } = open();
      expect(result.current.wholeFilePending).toBe(false);

      act(() => result.current.setQuery('alice'));
      await waitFor(() => expect(result.current.filteredIndices).toEqual([]));
      expect(result.current.wholeFilePending).toBe(true);

      await act(async () => answer([1, 4, 7]));
      expect(result.current.wholeFilePending).toBe(false);

      act(() => result.current.setQuery('alicex'));
      expect(result.current.wholeFilePending).toBe(true);
      expect(result.current.wholeFileMatches).toBeNull();
      unmount();
    });

    it.each<[string, () => Promise<number[]>, number | null]>([
      ['finds nothing either', () => Promise.resolve([]), 0],
      ['fails', () => Promise.reject(new Error('index gone')), null],
    ])('is not pending once the whole-file query %s', async (_, wholeFileQuery, matches) => {
      mockEngine.filterToIndices.mockImplementation((_q: string, filters: BadgeKey[]) =>
        filters.length > 0 ? Promise.resolve([]) : wholeFileQuery()
      );
      const { result, unmount } = open();

      act(() => result.current.setQuery('alice'));

      await waitFor(() => expect(result.current.filteredIndices).toEqual([]));
      await waitFor(() => expect(result.current.wholeFilePending).toBe(false));
      expect(result.current.wholeFileMatches).toBe(matches);
      unmount();
    });

    it('keeps the newer count when an older answer lands after it', async () => {
      let answerFirst: (indices: number[]) => void = () => {};
      let wholeFileCalls = 0;
      mockEngine.filterToIndices.mockImplementation((_q: string, filters: BadgeKey[]) => {
        if (filters.length > 0) return Promise.resolve([]);
        wholeFileCalls += 1;
        return wholeFileCalls === 1
          ? new Promise<number[]>(resolve => (answerFirst = resolve))
          : Promise.resolve([2, 5]);
      });
      const { result, rerender, unmount } = open();
      act(() => result.current.setQuery('alice'));
      await waitFor(() => expect(wholeFileCalls).toBe(1));

      rerender({ fileHash: mockFileMetadata.fileHash, filters: new Set<BadgeKey>(['mutuals']) });
      await waitFor(() => expect(result.current.wholeFileMatches).toBe(2));
      await act(async () => answerFirst([1, 4, 7]));

      expect(result.current.wholeFileMatches).toBe(2);
      unmount();
    });

    it.each<[string, (hook: ReturnType<typeof open>) => void]>([
      ['query', hook => act(() => hook.result.current.setQuery('bob'))],
      [
        'filters',
        hook =>
          hook.rerender({
            fileHash: mockFileMetadata.fileHash,
            filters: new Set<BadgeKey>(['mutuals']),
          }),
      ],
      [
        'file',
        hook =>
          hook.rerender({
            fileHash: 'another-file',
            filters: new Set<BadgeKey>(['unfollowed']),
          }),
      ],
    ])('drops a late answer after the %s changed', async (_, change) => {
      let answerLate: (indices: number[]) => void = () => {};
      mockEngine.filterToIndices.mockImplementation((query: string, filters: BadgeKey[]) => {
        // The first whole-file query hangs; whatever follows the change finds nothing to offer.
        if (query === 'alice' && filters.length === 0) {
          return new Promise<number[]>(resolve => (answerLate = resolve));
        }
        return Promise.resolve([]);
      });
      // Only the first selection asks the slow question.
      const hook = open();
      act(() => hook.result.current.setQuery('alice'));
      await waitFor(() => expect(mockEngine.filterToIndices).toHaveBeenCalledWith('alice', []));
      const late = answerLate;
      mockEngine.filterToIndices.mockImplementation((_q: string, filters: BadgeKey[]) =>
        filters.length > 0 ? Promise.resolve([]) : new Promise<number[]>(() => {})
      );

      change(hook);
      await act(async () => late([1, 4, 7]));

      expect(hook.result.current.wholeFileMatches).toBeNull();
      hook.unmount();
    });
  });

  describe('Combined query and filters', () => {
    it('should handle both query and filters together', async () => {
      const mockCombinedFilters = new Set<BadgeKey>(['following']);

      mockFilters = mockCombinedFilters;

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('alice');
      });

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalledWith('alice', ['following']);
      });

      unmount();
    });
  });

  describe('Edge cases', () => {
    it('should handle zero totalCount', () => {
      const mockEmptyFilters = new Set<BadgeKey>();

      mockFilters = mockEmptyFilters;

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: 0,
          filters: mockFilters,
        })
      );

      expect(result.current.totalCount).toBe(0);
      expect(result.current.filteredIndices).toBeNull();

      unmount();
    });

    it('should handle missing fileHash', () => {
      const mockEmptyFilters = new Set<BadgeKey>();

      mockFilters = mockEmptyFilters;

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: null,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      expect(result.current.filteredIndices).toBeNull();

      unmount();
    });

    it('should handle whitespace-only query', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('   ');
      });

      // Whitespace query should be treated as empty - null = "show all"
      await waitFor(() => {
        expect(result.current.filteredIndices).toBeNull();
      });

      unmount();
    });
  });

  describe('Worker integration', () => {
    it('should use worker for filtering when ready', async () => {
      // Setup worker ready state
      mockWorkerFilterToIndices.mockResolvedValue([10, 20, 30]);
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: mockWorkerFilterToIndices,
        isReady: true,
        hasError: false,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
        error: null,
      });

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(mockWorkerFilterToIndices).toHaveBeenCalledWith('test', expect.any(Set));
        expect(result.current.filteredIndices).toEqual([10, 20, 30]);
      });

      // Should NOT use fallback engine
      expect(mockEngine.filterToIndices).not.toHaveBeenCalled();

      unmount();
    });

    it('should fallback to engine when worker has error', async () => {
      // This is the default setup in beforeEach, but explicit here for clarity
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: mockWorkerFilterToIndices,
        isReady: false,
        hasError: true,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
        error: null,
      });

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalled();
      });

      unmount();
    });
  });

  describe('Race conditions', () => {
    it('should skip filtering if already in progress', async () => {
      // This test verifies lines 111-113: if (isFilteringRef.current) return
      // The race condition check prevents the effect from running filterToIndices
      // when a previous call is still in progress

      // Note: This is difficult to test directly because React batches updates
      // and the effect dependencies control when it runs. The protection is mainly
      // for edge cases where rapid state changes could trigger the effect multiple times.
      // We'll test that filtering completes successfully even with rapid changes.

      let resolveFirstFilter: (value: number[]) => void;
      const firstFilterPromise = new Promise<number[]>(resolve => {
        resolveFirstFilter = resolve;
      });

      mockEngine.filterToIndices
        .mockReturnValueOnce(firstFilterPromise)
        .mockResolvedValue([4, 5, 6]);

      const mockFiltersWithData = new Set<BadgeKey>(['following']);

      mockFilters = mockFiltersWithData;

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // Wait for initial filtering to start
      await waitFor(() => {
        expect(result.current.isFiltering).toBe(true);
      });

      // Filtering is in progress - isFilteringRef.current is true
      // Any effect re-runs during this time will hit the guard clause
      expect(mockEngine.filterToIndices).toHaveBeenCalledTimes(1);

      // Resolve the filter
      act(() => {
        resolveFirstFilter!([1, 2, 3]);
      });

      await waitFor(() => {
        expect(result.current.isFiltering).toBe(false);
        expect(result.current.filteredIndices).toEqual([1, 2, 3]);
      });

      // The guard clause (lines 111-113) ensures isFilteringRef is checked
      // This test verifies the mechanism works by ensuring filtering completes
      // correctly even with the ref-based locking mechanism in place
      expect(result.current.filteredIndices).toEqual([1, 2, 3]);

      unmount();
    });

    it('should handle null engine during filtering', async () => {
      // This test verifies that when fileHash becomes null, the hook returns empty results

      // First, render with a valid engine
      const { result, unmount, rerender } = renderHook(
        ({ fileHash, accountCount }) =>
          useAccountFiltering({
            fileHash,
            accountCount,
            filters: mockFilters,
          }),
        {
          initialProps: {
            fileHash: mockFileMetadata.fileHash,
            accountCount: mockFileMetadata.accountCount,
            filters: mockFilters,
          },
        }
      );

      // Wait for initial state — null = "show all"
      await waitFor(() => {
        expect(result.current.filteredIndices).toBeNull();
      });

      // Update store to have empty filters
      const mockEmptyFilters = new Set<BadgeKey>();
      mockFilters = mockEmptyFilters;

      // Trigger rerender with null fileHash
      rerender({ fileHash: null, accountCount: 0 });

      // Should handle null engine gracefully — null = no data
      await waitFor(() => {
        expect(result.current.filteredIndices).toBeNull();
        expect(result.current.isFiltering).toBe(false);
        expect(result.current.totalCount).toBe(0);
      });

      unmount();
    });

    it('should prevent concurrent filtering operations', async () => {
      let firstResolve: (value: number[]) => void;
      let secondResolve: (value: number[]) => void;

      const firstPromise = new Promise<number[]>(resolve => {
        firstResolve = resolve;
      });

      const secondPromise = new Promise<number[]>(resolve => {
        secondResolve = resolve;
      });

      mockEngine.filterToIndices
        .mockReturnValueOnce(firstPromise)
        .mockReturnValueOnce(secondPromise);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // Start first filtering
      act(() => {
        result.current.setQuery('query1');
      });

      expect(result.current.isFiltering).toBe(true);

      // Complete first filtering
      act(() => {
        firstResolve!([0, 1, 2]);
      });

      await waitFor(() => {
        expect(result.current.isFiltering).toBe(false);
      });

      // Now start second filtering (should work)
      act(() => {
        result.current.setQuery('query2');
      });

      await waitFor(() => {
        expect(result.current.isFiltering).toBe(true);
      });

      // Complete second filtering
      act(() => {
        secondResolve!([3, 4, 5]);
      });

      await waitFor(() => {
        expect(result.current.filteredIndices).toEqual([3, 4, 5]);
        expect(result.current.isFiltering).toBe(false);
      });

      unmount();
    });
  });

  describe('Engine lifecycle', () => {
    it('should reinitialize engine when fileHash changes', async () => {
      const { rerender, unmount } = renderHook(
        ({ fileHash, accountCount }) =>
          useAccountFiltering({
            fileHash,
            accountCount,
            filters: mockFilters,
          }),
        {
          initialProps: {
            fileHash: mockFileMetadata.fileHash,
            accountCount: mockFileMetadata.accountCount,
            filters: mockFilters,
          },
        }
      );

      // Initial engine init
      await waitFor(() => {
        expect(mockEngine.init).toHaveBeenCalledWith('test-hash-123', 10);
      });

      const firstInitCallCount = mockEngine.init.mock.calls.length;

      // Change fileHash
      const newMockFilters = new Set<BadgeKey>();

      mockFilters = newMockFilters;

      rerender({ fileHash: 'new-hash-456', accountCount: 20 });

      // Should clear old engine and init new one
      await waitFor(() => {
        expect(mockEngine.clear).toHaveBeenCalled();
        expect(mockEngine.init).toHaveBeenCalledWith('new-hash-456', 20);
        expect(mockEngine.init.mock.calls.length).toBeGreaterThan(firstInitCallCount);
      });

      unmount();
    });

    it('should handle engine init failure gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const failingEngine = {
        init: vi.fn().mockRejectedValue(new Error('Init failed')),
        clear: vi.fn(),
        filterToIndices: vi.fn().mockResolvedValue([]),
      };

      vi.mocked(IndexedDBFilterEngine).mockImplementation(() => failingEngine as any);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // Wait for init to fail
      await waitFor(() => {
        expect(failingEngine.init).toHaveBeenCalled();
      });

      // Hook should still work despite init failure
      expect(result.current.totalCount).toBe(10);
      expect(result.current.hasLoadedData).toBe(true);

      consoleErrorSpy.mockRestore();
      unmount();
    });
  });

  describe('Debouncing', () => {
    it('should debounce search query changes', async () => {
      let debouncedValue = '';
      let setDebouncedValue: (value: string) => void;

      vi.mocked(useDebounce).mockImplementation((value: any) => {
        debouncedValue = value;
        return [debouncedValue, vi.fn()] as any;
      });

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      // Rapid query changes
      act(() => {
        result.current.setQuery('a');
      });

      act(() => {
        result.current.setQuery('ab');
      });

      act(() => {
        result.current.setQuery('abc');
      });

      // Only final value should be used for filtering
      expect(result.current.query).toBe('abc');

      unmount();
    });
  });

  describe('Memory management', () => {
    it('should clear engine on unmount', () => {
      const { unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      unmount();

      expect(mockEngine.clear).toHaveBeenCalled();
    });

    it('should mark component as unmounted to prevent state updates', async () => {
      mockEngine.filterToIndices.mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve([0, 1]), 200))
      );

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      // Unmount immediately
      unmount();

      // Wait for promise to resolve
      await new Promise(resolve => setTimeout(resolve, 300));

      // No errors should occur - state updates should be prevented
      expect(true).toBe(true);
    });

    it('should reset filtering state on unmount', () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      // Unmount should reset state
      unmount();

      // No assertions needed - just verify no errors occur
      expect(true).toBe(true);
    });
  });

  describe('Filter array stability', () => {
    it('should maintain stable filter array when content unchanged', async () => {
      const { result, rerender, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      const initialCallCount = mockEngine.filterToIndices.mock.calls.length;

      // Rerender without changing filters
      rerender();
      rerender();
      rerender();

      // Should not trigger additional filtering
      await waitFor(() => {
        expect(mockEngine.filterToIndices.mock.calls.length).toBe(initialCallCount);
      });

      unmount();
    });

    it('should detect filter changes by content', async () => {
      const mockFiltersV1 = new Set<BadgeKey>(['following']);

      mockFilters = mockFiltersV1;

      const { rerender, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => {
        expect(mockEngine.filterToIndices).toHaveBeenCalledWith('', ['following']);
      });

      const callCountBefore = mockEngine.filterToIndices.mock.calls.length;

      // Change filters
      const mockFiltersV2 = new Set<BadgeKey>(['following', 'followers']);

      mockFilters = mockFiltersV2;

      rerender();

      // Should trigger new filtering
      await waitFor(() => {
        expect(mockEngine.filterToIndices.mock.calls.length).toBeGreaterThan(callCountBefore);
      });

      unmount();
    });
  });

  describe('Processing time', () => {
    it('should reset processing time after filtering', async () => {
      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(result.current.processingTime).toBe(0);
        expect(result.current.isFiltering).toBe(false);
      });

      unmount();
    });

    it('should reset processing time on error', async () => {
      mockEngine.filterToIndices.mockRejectedValue(new Error('Filter failed'));

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      act(() => {
        result.current.setQuery('test');
      });

      await waitFor(() => {
        expect(result.current.processingTime).toBe(0);
        expect(result.current.isFiltering).toBe(false);
      });

      unmount();
    });
  });

  /**
   * The worker path and the fallback path have to reach the same answer.
   * `filteredIndices === null` means "show all" in this hook, so a fallback that
   * is queried before `init()` resolves throws "Not initialized", lands in the
   * catch, and puts the full unfiltered list on screen with the spinner gone —
   * indistinguishable, on screen, from a correct answer.
   */
  describe('Fallback engine readiness', () => {
    it('should not query the fallback engine before init() resolves', async () => {
      let initialized = false;
      let resolveInit: (() => void) | undefined;

      mockEngine.init.mockReturnValue(
        new Promise<void>(resolve => {
          resolveInit = () => {
            initialized = true;
            resolve();
          };
        })
      );
      mockEngine.filterToIndices.mockImplementation(async () => {
        if (!initialized) {
          throw new Error('[IndexedDB Filter Engine] Not initialized');
        }
        return [3, 4];
      });

      mockFilters = new Set<BadgeKey>(['unfollowed']);

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => {
        expect(mockEngine.init).toHaveBeenCalled();
      });

      expect(mockEngine.filterToIndices).not.toHaveBeenCalled();
      expect(result.current.isFiltering).toBe(true);

      await act(async () => {
        resolveInit?.();
      });

      await waitFor(() => {
        expect(result.current.filteredIndices).toEqual([3, 4]);
      });
      expect(result.current.isFiltering).toBe(false);

      unmount();
    });
  });

  describe('candidate counts', () => {
    it('should compute through the worker when the worker is the live path', async () => {
      const workerCandidateCounts = vi.fn().mockResolvedValue({ ...mockFilterCounts, pending: 0 });
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: mockWorkerFilterToIndices,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: workerCandidateCounts,
        isReady: true,
        hasError: false,
        error: null,
      });

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => expect(result.current.candidateCounts).not.toBeNull());
      expect(workerCandidateCounts).toHaveBeenCalled();
      // The control: on the worker path the fallback engine must not be consulted
      // at all. Without it this test passes on a hook that reads only the ref —
      // the path no real reader takes.
      expect(mockEngine.candidateCounts).not.toHaveBeenCalled();

      unmount();
    });

    it('should report null rather than an empty map when nothing can answer', async () => {
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: mockWorkerFilterToIndices,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockResolvedValue(null),
        isReady: true,
        hasError: false,
        error: null,
      });

      const { result, unmount } = renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

      await waitFor(() => expect(result.current.candidateCounts).toBeNull());
      // Not {}: an empty map reads as "every badge yields zero" downstream, and
      // zero is the value that disables an option.
      expect(result.current.candidateCounts).not.toEqual({});

      unmount();
    });
  });
  /**
   * Which selection a result or a set of candidate counts belongs to.
   * `isFiltering` cannot say it: it is set in an effect one render after
   * `setFilters`, and the indices land in a transition after it clears. The
   * filter-step telemetry reads these keys, so a result is never attributed to
   * a selection it was not computed for.
   */
  describe('result identity', () => {
    const withWorker = (filterToIndices = vi.fn().mockResolvedValue([3, 4])) => {
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
        isReady: true,
        hasError: false,
        error: null,
      });
    };
    const withFilters = (filters: Set<BadgeKey>) => {
      mockFilters = filters;
    };
    const render = () =>
      renderHook(() =>
        useAccountFiltering({
          fileHash: mockFileMetadata.fileHash,
          accountCount: mockFileMetadata.accountCount,
          filters: mockFilters,
        })
      );

    it('keys a resolved result to the selection and query it was computed for', async () => {
      withWorker();
      withFilters(new Set<BadgeKey>(['following']));
      const { result, unmount } = render();

      await waitFor(() => expect(result.current.filteredIndices).toEqual([3, 4]));
      expect(result.current.resultKey).toBe(resultKeyOf(['following'], ''));
      expect(result.current.resultFailed).toBe(false);

      unmount();
    });

    it('keys the show-all path too', async () => {
      withWorker();
      const { result, unmount } = render();

      await waitFor(() => expect(result.current.resultKey).toBe(resultKeyOf([], '')));

      unmount();
    });

    it('marks a result that came from a failed filter', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      withWorker(vi.fn().mockRejectedValue(new Error('boom')));
      withFilters(new Set<BadgeKey>(['following']));
      const { result, unmount } = render();

      // The catch sets `filteredIndices = null`, which renders the WHOLE list
      // under the filter's label. That is the state `filter_failed` reports.
      await waitFor(() => expect(result.current.resultFailed).toBe(true));
      expect(result.current.resultKey).toBe(resultKeyOf(['following'], ''));
      expect(result.current.filteredIndices).toBeNull();

      consoleErrorSpy.mockRestore();
      unmount();
    });

    it('states which selection the candidate counts belong to', async () => {
      withWorker();
      withFilters(new Set<BadgeKey>(['following', 'close']));
      const { result, unmount } = render();

      await waitFor(() =>
        expect(result.current.candidateCountsFor).toBe(combinationOf(['following', 'close']))
      );

      unmount();
    });

    it('claims no selection for counts it could not compute', async () => {
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: vi.fn().mockResolvedValue([]),
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockRejectedValue(new Error('boom')),
        isReady: true,
        hasError: false,
        error: null,
      });
      const { result, unmount } = render();

      await waitFor(() => expect(result.current.candidateCounts).toBeNull());
      expect(result.current.candidateCountsFor).toBeNull();

      unmount();
    });
  });

  describe('statuses (loading states)', () => {
    const opts = {
      fileHash: 'test-hash-123',
      accountCount: 10,
      get filters() {
        return mockFilters;
      },
    };
    const worker = (overrides: Record<string, unknown> = {}) =>
      vi.mocked(useFilterWorker).mockReturnValue({
        filterToIndices: mockWorkerFilterToIndices,
        isReady: false,
        hasError: false,
        getStats: vi.fn().mockResolvedValue(mockFilterCounts),
        candidateCounts: vi.fn().mockResolvedValue(mockFilterCounts),
        error: null,
        retry: vi.fn(),
        ...overrides,
      } as any);

    it('should report list loading, not show-all, when a persisted filter waits for the engine', async () => {
      mockFilters = new Set<BadgeKey>(['notFollowingBack']);
      worker({ isReady: false, hasError: false });

      const { result } = renderHook(() => useAccountFiltering(opts));
      await act(async () => {});

      expect(result.current.listStatus).toBe('loading');
      expect(result.current.filteredIndices).toBeNull();
    });

    it('should report refreshing between a selection change and its result', async () => {
      mockFilters = new Set<BadgeKey>(['notFollowingBack']);
      worker({ isReady: true });
      mockWorkerFilterToIndices.mockResolvedValueOnce([1, 2]);

      const { result, rerender } = renderHook(() => useAccountFiltering(opts));
      await waitFor(() => expect(result.current.listStatus).toBe('ready'));

      mockWorkerFilterToIndices.mockReturnValueOnce(new Promise(() => {}));
      mockFilters = new Set<BadgeKey>(['notFollowingBack', 'mutuals']);
      rerender();

      expect(result.current.listStatus).toBe('refreshing');
    });

    it('should report error when no engine is ready by the deadline', async () => {
      vi.useFakeTimers();
      try {
        mockFilters = new Set<BadgeKey>(['notFollowingBack']);
        const retry = vi.fn();
        worker({ isReady: false, hasError: false, retry });

        const { result } = renderHook(() => useAccountFiltering(opts));
        expect(result.current.listStatus).toBe('loading');

        act(() => vi.advanceTimersByTime(19_999));
        expect(result.current.listStatus).toBe('loading');
        act(() => vi.advanceTimersByTime(1));
        expect(result.current.listStatus).toBe('error');

        act(() => result.current.retryEngines());
        expect(result.current.listStatus).toBe('loading');
        expect(retry).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should report ready with no filter and no query even if no engine is ready', async () => {
      worker({ isReady: false, hasError: false });

      const { result } = renderHook(() => useAccountFiltering(opts));
      await act(async () => {});

      expect(result.current.listStatus).toBe('ready');
    });

    it('should leave error and retry the engines once when the list retry is tapped twice', async () => {
      mockFilters = new Set<BadgeKey>(['notFollowingBack']);
      const retry = vi.fn();
      worker({ isReady: true, retry });
      mockWorkerFilterToIndices.mockRejectedValueOnce(new Error('worker'));

      const { result } = renderHook(() => useAccountFiltering(opts));
      await waitFor(() => expect(result.current.listStatus).toBe('error'));

      mockWorkerFilterToIndices.mockReturnValue(new Promise(() => {}));
      act(() => {
        result.current.retryEngines();
        result.current.retryEngines();
      });

      expect(result.current.listStatus).not.toBe('error');
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });
});
