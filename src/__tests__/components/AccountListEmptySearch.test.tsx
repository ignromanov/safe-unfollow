import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initRealI18n } from '@tests/utils/real-i18n';
import { AccountList } from '@/components/AccountList';

// Real i18n: the button is a plural key, which the global mock returns as the key itself.
vi.unmock('react-i18next');
vi.mock('@/hooks/useAccountDataSource', () => ({
  useAccountDataSource: () => ({ getAccount: vi.fn() }),
}));

const offer = (matches: number, onShowAll = vi.fn()) => ({
  listName: 'Unfollowed by you',
  matches,
  onShowAll,
});
const list = (emptySearch?: ReturnType<typeof offer>) => (
  <AccountList
    fileHash="h"
    accountCount={100}
    accountIndices={[]}
    hasLoadedData
    listStatus="ready"
    dateZones={null}
    activeFilter={{ label: 'Unfollowed by you' }}
    searchActive
    onClearFilters={vi.fn()}
    emptySearch={emptySearch}
  />
);

describe('AccountList: a search that misses the open list', () => {
  beforeAll(initRealI18n);

  it('names the list and offers the matches in the whole file', async () => {
    const onShowAll = vi.fn();
    render(list(offer(3, onShowAll)));

    expect(screen.getByText('No matches in Unfollowed by you')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show 3 matches in the whole file' }));

    expect(onShowAll).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the file has no match either', offer(0)],
    ['nothing is offered', undefined],
  ])('keeps the usual empty state when %s', (_, emptySearch) => {
    render(list(emptySearch));

    expect(screen.queryByRole('button', { name: /in the whole file/ })).not.toBeInTheDocument();
    expect(
      screen.getByText('No accounts match the "Unfollowed by you" filter')
    ).toBeInTheDocument();
  });
});
