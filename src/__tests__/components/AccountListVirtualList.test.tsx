import { AccountList } from '@/components/AccountList';
import type { AccountBadges } from '@/core/types';
import { estimateRowHeight } from '@/components/account-row-geometry';
import { fireEvent, render, screen } from '@testing-library/react';

const virtualizerStub = vi.hoisted(() => ({
  measure: vi.fn(),
  measureElement: vi.fn(),
  items: [
    { key: '0', index: 0, start: 0, size: 100 },
    { key: '1', index: 1, start: 100, size: 100 },
    { key: '2', index: 2, start: 200, size: 100 },
  ],
}));

// Mock @tanstack/react-virtual
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: vi.fn(() => ({
    getTotalSize: () => 300,
    getVirtualItems: () => virtualizerStub.items,
    scrollToIndex: vi.fn(),
    measure: virtualizerStub.measure,
    measureElement: virtualizerStub.measureElement,
  })),
}));

// Mock lucide-react icons
// Partial: the row's cleanup marks import their own icons from the real module.
vi.mock('lucide-react', async importOriginal => ({
  ...(await importOriginal<typeof import('lucide-react')>()),
  ExternalLink: () => <span data-testid="external-link-icon">→</span>,
  User: () => <span data-testid="user-icon">👤</span>,
  Ghost: () => <span data-testid="ghost-icon">👻</span>,
}));

// Mock store
vi.mock('@/lib/store', () => ({
  useAppStore: vi.fn(selector => {
    const state = {
      fileMetadata: {
        fileHash: 'test-hash',
        accountCount: 100,
        name: 'test.zip',
        size: 1024,
        uploadDate: new Date(),
      },
    };
    return selector(state);
  }),
}));

// Mock analytics (V9: profileClick removed, only aggregation via onAccountClick)
vi.mock('@/lib/analytics', () => ({
  analytics: {
    resultsScrollDepth: vi.fn(),
  },
}));

// Mock useAccountDataSource
const mockAccounts: AccountBadges[] = [
  { username: 'test_user_0', badges: { following: true } },
  { username: 'test_user_1', badges: { followers: true } },
  { username: 'test_user_2', badges: { mutuals: true } },
  { username: 'test_user_3', badges: {} },
  { username: 'test_user_4', badges: {} },
];

vi.mock('@/hooks/useAccountDataSource', () => ({
  useAccountDataSource: vi.fn(() => ({
    getAccount: vi.fn((index: number) => mockAccounts[index]),
  })),
}));

describe('AccountList Virtual List', () => {
  const defaultProps = {
    dateZones: null,
    fileHash: 'test-hash',
    accountCount: 100,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render virtual list with correct structure', () => {
    const accountIndices = [0, 1, 2];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    expect(screen.getByRole('feed', { name: 'Accounts (3)' })).toBeInTheDocument();
  });

  it('should render visible accounts', () => {
    const accountIndices = [0, 1, 2];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    expect(screen.getByText('@test_user_0')).toBeInTheDocument();
    expect(screen.getByText('@test_user_1')).toBeInTheDocument();
    expect(screen.getByText('@test_user_2')).toBeInTheDocument();
  });

  it('should handle large datasets efficiently', () => {
    const largeIndices = Array.from({ length: 10000 }, (_, i) => i);
    render(<AccountList {...defaultProps} accountIndices={largeIndices} hasLoadedData={true} />);

    // Should only render visible items (3 mocked)
    expect(screen.getByRole('feed', { name: 'Accounts (10,000)' })).toBeInTheDocument();
    expect(screen.getByText('@test_user_0')).toBeInTheDocument();
  });

  it('should handle null indices as show-all', () => {
    render(<AccountList {...defaultProps} accountIndices={null} hasLoadedData={true} />);

    // null = "show all", count comes from accountCount prop
    expect(screen.getByRole('feed', { name: 'Accounts (100)' })).toBeInTheDocument();
    expect(screen.getByText('@test_user_0')).toBeInTheDocument();
  });

  it('should handle empty dataset', () => {
    render(<AccountList {...defaultProps} accountIndices={[]} hasLoadedData={true} />);

    expect(screen.getByText('No users found')).toBeInTheDocument();
  });

  it('should handle single item', () => {
    const singleIndices = [0];
    render(<AccountList {...defaultProps} accountIndices={singleIndices} hasLoadedData={true} />);

    expect(screen.getByRole('feed', { name: 'Accounts (1)' })).toBeInTheDocument();
    expect(screen.getByText('@test_user_0')).toBeInTheDocument();
  });

  it('should not render when data not loaded', () => {
    const { container } = render(
      <AccountList {...defaultProps} accountIndices={[0, 1]} hasLoadedData={false} />
    );

    expect(container.firstChild).toBeNull();
  });

  it('should handle external links correctly and track analytics', () => {
    const accountIndices = [0];
    const mockOnAccountClick = vi.fn();
    render(
      <AccountList
        {...defaultProps}
        accountIndices={accountIndices}
        hasLoadedData={true}
        onAccountClick={mockOnAccountClick}
      />
    );

    // AccountItem renders <div role="article"> wrapping the <a href> link
    const articles = screen.getAllByRole('article');
    const firstArticle = articles[0];
    const firstLink = firstArticle.querySelector('a');

    expect(firstArticle).toBeDefined();
    expect(firstLink).toHaveAttribute('href', 'https://instagram.com/test_user_0');
    expect(firstArticle.textContent).toContain('@test_user_0');

    // Click link to verify aggregation callback (V9: profileClick removed)
    fireEvent.click(firstLink!);
    expect(mockOnAccountClick).toHaveBeenCalledWith(['following']); // aggregation callback
  });

  it('should display badges correctly', () => {
    const accountIndices = [0, 1, 2];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    expect(screen.getByText('Following')).toBeInTheDocument();
    expect(screen.getByText('Followers')).toBeInTheDocument();
    expect(screen.getByText('Mutuals')).toBeInTheDocument();
  });

  it('should render list header with count', () => {
    const accountIndices = [0, 1, 2, 3, 4];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    expect(screen.getByRole('feed', { name: 'Accounts (5)' })).toBeInTheDocument();
  });

  it('should render with external links to Instagram', () => {
    const accountIndices = [0];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    const links = screen.getAllByRole('link');
    const instagramLinks = links.filter(el => el.getAttribute('href')?.includes('instagram.com'));
    expect(instagramLinks.length).toBeGreaterThan(0);
  });

  it('should have feed role on virtual list container', () => {
    const accountIndices = [0, 1, 2];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    expect(screen.getByRole('feed')).toBeInTheDocument();
  });

  it('should have article role with aria-posinset on account items', () => {
    const accountIndices = [0, 1, 2];
    render(<AccountList {...defaultProps} accountIndices={accountIndices} hasLoadedData={true} />);

    const articles = screen.getAllByRole('article');
    expect(articles[0]).toHaveAttribute('aria-posinset', '1');
    expect(articles[0]).toHaveAttribute('aria-setsize', '3');
  });

  it('caps its height rather than pinning it, so the page below the list is reachable (populated list)', () => {
    const { container } = render(
      <AccountList
        fileHash="abc"
        accountCount={5000}
        accountIndices={null}
        hasLoadedData
        dateZones={null}
      />
    );

    const card = container.firstChild as HTMLElement;
    // A pinned height leaves only the sticky header to start a page scroll from,
    // which nobody discovers. See D9.
    expect(card.className).not.toMatch(/\bh-\[85dvh\]/);
    expect(card.className).toMatch(/max-h-\[65dvh\]/);
    expect(card.className).toMatch(/md:max-h-\[90dvh\]/);
  });

  it('caps its height rather than pinning it, so the page below the list is reachable (empty state)', () => {
    // displayCount === 0 branch: a filtered-to-nothing search is the worst case for
    // a pinned height — a full-viewport card with nothing in it. See D9.
    const { container } = render(
      <AccountList
        fileHash="abc"
        accountCount={5000}
        accountIndices={[]}
        hasLoadedData
        dateZones={null}
      />
    );

    const card = container.firstChild as HTMLElement;
    expect(card.className).not.toMatch(/\bh-\[85dvh\]/);
    expect(card.className).toMatch(/max-h-\[65dvh\]/);
    expect(card.className).toMatch(/md:max-h-\[90dvh\]/);
  });

  it('keeps overscroll-contain, which guards Android pull-to-refresh at the list top', () => {
    const { container } = render(
      <AccountList
        fileHash="abc"
        accountCount={5000}
        accountIndices={null}
        hasLoadedData
        dateZones={null}
      />
    );

    expect(container.querySelector('.overscroll-contain')).not.toBeNull();
  });

  describe('row measurement', () => {
    const stubMatchMedia = (matches: boolean) => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches }))
      );
    };

    // Index 0 has data; index 9 does not, so it renders a skeleton.
    const loadedAndSkeleton = () => {
      virtualizerStub.items = [
        { key: '0', index: 0, start: 0, size: 100 },
        { key: '9', index: 9, start: 100, size: 100 },
      ];
    };

    const wrappers = (container: HTMLElement) => ({
      loaded: container.querySelector('[data-index="0"]') as HTMLElement,
      skeleton: container.querySelector(
        '[role="feed"] > div > div:not([data-index])'
      ) as HTMLElement,
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      virtualizerStub.items = [
        { key: '0', index: 0, start: 0, size: 100 },
        { key: '1', index: 1, start: 100, size: 100 },
        { key: '2', index: 2, start: 200, size: 100 },
      ];
    });

    it('measures a loaded row and gives it no inline height', () => {
      stubMatchMedia(false);
      loadedAndSkeleton();
      const { container } = render(
        <AccountList {...defaultProps} accountIndices={null} hasLoadedData />
      );

      const { loaded } = wrappers(container);
      expect(loaded).not.toBeNull();
      expect(loaded.style.height).toBe('');
      expect(loaded.style.transform).toBe('translateY(0px)');
    });

    it.each([
      [null, false],
      [{ following: 'local' as const }, true],
    ])('holds a skeleton at the estimate for dateZones=%j', (dateZones, reserveDateLine) => {
      stubMatchMedia(false);
      loadedAndSkeleton();
      const { container } = render(
        <AccountList {...defaultProps} dateZones={dateZones} accountIndices={null} hasLoadedData />
      );

      const { skeleton } = wrappers(container);
      expect(skeleton.hasAttribute('data-index')).toBe(false);
      expect(skeleton.style.height).toBe(
        `${estimateRowHeight({ reserveDateLine, desktop: false })}px`
      );
    });

    it('sizes the skeleton for a desktop viewport', () => {
      stubMatchMedia(true);
      loadedAndSkeleton();
      const { container } = render(
        <AccountList {...defaultProps} accountIndices={null} hasLoadedData />
      );

      expect(wrappers(container).skeleton.style.height).toBe(
        `${estimateRowHeight({ reserveDateLine: false, desktop: true })}px`
      );
    });

    it('drops cached sizes when the zones resolve and the estimate changes', () => {
      stubMatchMedia(false);
      loadedAndSkeleton();
      const { container, rerender } = render(
        <AccountList {...defaultProps} accountIndices={null} hasLoadedData />
      );
      expect(wrappers(container).skeleton.style.height).toBe('84px');
      virtualizerStub.measure.mockClear();

      rerender(
        <AccountList
          {...defaultProps}
          dateZones={{ following: 'local' }}
          accountIndices={null}
          hasLoadedData
        />
      );

      expect(wrappers(container).skeleton.style.height).toBe('104px');
      expect(virtualizerStub.measure).toHaveBeenCalled();
    });

    it('renders when matchMedia does not exist (prerender, jsdom) and uses the mobile estimate', () => {
      vi.stubGlobal('matchMedia', undefined);
      loadedAndSkeleton();
      const { container } = render(
        <AccountList {...defaultProps} accountIndices={null} hasLoadedData />
      );

      expect(wrappers(container).skeleton.style.height).toBe('84px');
    });
  });
});
