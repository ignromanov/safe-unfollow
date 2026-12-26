import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SortControl, UndatedNote } from '@/components/results/SortControl';
import type { ListOrder } from '@/hooks/useListOrder';
import { registerProSheetOpener, resetProSheetOpener } from '@/lib/pro/pro-sheet-opener';
import { initRealI18n } from '@tests/utils/real-i18n';

vi.unmock('react-i18next');

const onChoose = vi.fn();
const onProSheet = vi.fn();

function openSheet(props: { order?: ListOrder; hasDates?: boolean; datesAllowed?: boolean } = {}) {
  render(<SortControl order="az" hasDates datesAllowed onChoose={onChoose} {...props} />);
  const opener = screen.getByRole('button', { name: /^Sort the list/ });
  // Not focused first on purpose: Safari does not focus a button that is clicked.
  fireEvent.click(opener);
  const sheet = screen.getByRole('dialog', { name: 'Sort the list' });
  const names = within(sheet)
    .getAllByRole('button')
    .map(button => button.textContent)
    .filter(name => name !== 'Close');
  return { opener, sheet, names };
}

describe('SortControl', () => {
  beforeAll(initRealI18n);
  beforeEach(() => {
    vi.clearAllMocks();
    registerProSheetOpener(onProSheet);
  });
  afterEach(resetProSheetOpener);

  it('names the order the list is in', () => {
    const { opener } = openSheet({ order: 'newest' });
    expect(opener).toHaveAccessibleName('Sort the list: Newest first');
    expect(opener).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('offers the four orders and marks the one the list is in', () => {
    const { sheet, names } = openSheet({ order: 'oldest' });
    expect(names).toEqual(['A to Z', 'Z to A', 'Oldest first', 'Newest first']);
    expect(sheet.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(within(sheet).getByRole('button', { name: 'Oldest first' })).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  it('offers only the orders by name when no row of the list has a date', () => {
    expect(openSheet({ hasDates: false }).names).toEqual(['A to Z', 'Z to A']);
  });

  // "Oldest first" alone does not say what is old: the account or the follow.
  it('says what each pair of orders goes by', () => {
    const { sheet } = openSheet();
    const inGroup = (name: string) =>
      within(within(sheet).getByRole('group', { name }))
        .getAllByRole('button')
        .map(button => button.textContent);
    expect(inGroup('Username')).toEqual(['A to Z', 'Z to A']);
    expect(inGroup('Follow date')).toEqual(['Oldest first', 'Newest first']);
  });

  it('needs no group names when there is one group', () => {
    const { sheet } = openSheet({ hasDates: false });
    expect(within(sheet).queryByRole('group')).toBeNull();
    expect(within(sheet).queryByText('Username')).toBeNull();
  });

  it('hands over the choice, closes and gives focus back', async () => {
    const { opener, sheet } = openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Newest first' }));
    expect(onChoose.mock.calls).toEqual([['newest']]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
    expect(onProSheet).not.toHaveBeenCalled();
  });

  describe('for a reader without Pro', () => {
    it('shows both date orders with the Pro tag, and the orders by name without it', () => {
      expect(openSheet({ datesAllowed: false }).names).toEqual([
        'A to Z',
        'Z to A',
        'Oldest firstPro',
        'Newest firstPro',
      ]);
    });

    it('opens the Pro sheet in place of sorting, once this sheet has closed', async () => {
      const { opener, sheet } = openSheet({ datesAllowed: false });
      fireEvent.click(within(sheet).getByRole('button', { name: /Oldest first/ }));
      await waitFor(() => expect(onProSheet).toHaveBeenCalled());
      expect(onProSheet.mock.calls).toEqual([[{ kind: 'sheet', source: 'sort' }]]);
      expect(onChoose).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    });

    it('sorts by name as for anyone', () => {
      const { sheet } = openSheet({ datesAllowed: false });
      fireEvent.click(within(sheet).getByRole('button', { name: 'Z to A' }));
      expect(onChoose.mock.calls).toEqual([['za']]);
    });
  });
});

describe('UndatedNote', () => {
  beforeAll(initRealI18n);

  it('says where the accounts without a date are, in a region that was there before', () => {
    const { container, rerender } = render(<UndatedNote shown={false} />);
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).toBeEmptyDOMElement();
    rerender(<UndatedNote shown />);
    expect(region).toHaveTextContent('Accounts without a date are at the end.');
  });
});
