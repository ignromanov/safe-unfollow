import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { listPickerProps } from '@tests/utils/list-picker-props';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ListRail } from '@/components/results/ListRail';
import { ListSheet } from '@/components/results/ListSheet';

vi.unmock('react-i18next');

const onChoose = vi.fn();
const onCombine = vi.fn();

// The sheet gives focus back to the rail's button, so the two are tested together.
function Page() {
  const [open, setOpen] = useState(false);
  const props = listPickerProps({ onChoose });
  return (
    <>
      <ListRail {...props} onOpenMenu={() => setOpen(true)} menuOpen={open} />
      <ListSheet
        {...props}
        onCombine={onCombine}
        open={open}
        onOpenChange={setOpen}
        fileLine="export.zip, 1,180 accounts"
      />
    </>
  );
}

// Not focused first on purpose: Safari does not focus a button that is clicked.
function openSheet() {
  onChoose.mockReset();
  onCombine.mockReset();
  render(<Page />);
  const opener = screen.getByRole('button', { name: 'All lists' });
  fireEvent.click(opener);
  return { opener, sheet: screen.getByRole('dialog', { name: 'Choose a list' }) };
}

const row = (sheet: HTMLElement, label: string) =>
  sheet.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;

async function expectClosedWithFocusOn(opener: HTMLElement) {
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await waitFor(() => expect(opener).toHaveFocus());
}

describe('ListSheet', () => {
  beforeAll(initRealI18n);

  it('names the file under its title', () => {
    const { sheet } = openSheet();

    expect(sheet).toHaveAccessibleDescription('export.zip, 1,180 accounts');
  });

  it('returns focus after a choice', async () => {
    const { opener, sheet } = openSheet();

    fireEvent.click(row(sheet, 'Mutuals, 40'));

    expect(onChoose).toHaveBeenCalledExactlyOnceWith('mutuals');
    await expectClosedWithFocusOn(opener);
  });

  it('returns focus after Escape', async () => {
    const { opener, sheet } = openSheet();

    fireEvent.keyDown(sheet, { key: 'Escape' });

    await expectClosedWithFocusOn(opener);
  });

  it('only closes when the open list is pressed again', async () => {
    const { opener, sheet } = openSheet();

    fireEvent.click(row(sheet, 'Not following back, 150'));

    expect(onChoose).not.toHaveBeenCalled();
    await expectClosedWithFocusOn(opener);
  });

  it('leaves focus to the filter sheet after Combine filters', async () => {
    const { opener } = openSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Combine filters' }));

    expect(onCombine).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Radix hands focus back in a timeout.
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(opener).not.toHaveFocus();
  });

  it('returns focus again when reopened after Combine filters', async () => {
    const { opener } = openSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Combine filters' }));
    await new Promise(resolve => setTimeout(resolve, 10));

    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    await expectClosedWithFocusOn(opener);
  });
});

describe('ListSheet with an open ready-made list', () => {
  beforeAll(initRealI18n);

  const openWith = () => {
    const onOpenChange = vi.fn();
    const chooseReadyMade = vi.fn();
    onChoose.mockReset();
    render(
      <ListSheet
        {...listPickerProps({
          onChoose,
          readyMade: {
            selected: 'notBackOver3y',
            counts: { notBackOver3y: 64, closeNotBack: 4 },
            onChoose: chooseReadyMade,
          },
        })}
        onCombine={onCombine}
        open
        onOpenChange={onOpenChange}
        fileLine="export.zip"
      />
    );
    return { sheet: screen.getByRole('dialog'), onOpenChange, chooseReadyMade };
  };

  it('should open the whole parent', () => {
    const { sheet, onOpenChange } = openWith();
    fireEvent.click(row(sheet, 'Not following back, 150'));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('notFollowingBack');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should pass on another part and close', () => {
    const { sheet, onOpenChange, chooseReadyMade } = openWith();
    fireEvent.click(row(sheet, 'Close friends, 4'));
    expect(chooseReadyMade).toHaveBeenCalledExactlyOnceWith('closeNotBack');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should only close on the part that is open', () => {
    const { sheet, onOpenChange, chooseReadyMade } = openWith();
    fireEvent.click(row(sheet, 'Over 3 years, 64'));
    expect(chooseReadyMade).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
