import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ExportSheet } from '@/components/export/ExportSheet';

describe('ExportSheet', () => {
  it('renders its children inside a dialog', () => {
    render(
      <ExportSheet open onOpenChange={vi.fn()}>
        <p>body</p>
      </ExportSheet>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });

  it('carries the bottom-sheet geometry the paywall was drawn against', () => {
    render(
      <ExportSheet open onOpenChange={vi.fn()}>
        <p>body</p>
      </ExportSheet>
    );

    // The four that decide it is a sheet and not a centred card. Asserting the
    // whole string would break on any unrelated class being added.
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-sm:bottom-0');
    expect(dialog.className).toContain('max-sm:rounded-t-3xl');
    expect(dialog.className).toContain('max-sm:translate-y-0');
    expect(dialog.className).toContain('max-sm:max-h-[90dvh]');
  });

  it('hides Radix’s own close button when the caller draws its own', () => {
    // Queried by data-slot, not by accessible name: the X's label comes from
    // t('buttons.close') in the `common` namespace, and this suite mocks only
    // `results`. A name query would pass or fail on the mock's shape rather than
    // on the prop under test.
    const { container, rerender } = render(
      <ExportSheet open onOpenChange={vi.fn()}>
        <p>body</p>
      </ExportSheet>
    );
    expect(document.querySelector('[data-slot="dialog-close"]')).not.toBeNull();

    rerender(
      <ExportSheet open onOpenChange={vi.fn()} showCloseButton={false}>
        <p>body</p>
      </ExportSheet>
    );
    expect(document.querySelector('[data-slot="dialog-close"]')).toBeNull();
    expect(container).toBeTruthy();
  });

  it('opens over another sheet and, closed, hands focus back to what opened it', async () => {
    // Pro opens over the return question or the format dialog, both state-driven: no Radix
    // trigger, so without this the focus would drop to <body> on close.
    function Stack() {
      const [top, setTop] = useState(false);
      return (
        <>
          <ExportSheet open onOpenChange={vi.fn()}>
            <button type="button" onClick={() => setTop(true)}>
              open over
            </button>
          </ExportSheet>
          <ExportSheet open={top} onOpenChange={setTop}>
            <p>over</p>
          </ExportSheet>
        </>
      );
    }
    render(<Stack />);
    const opener = screen.getByRole('button', { name: 'open over' });
    opener.focus();
    fireEvent.click(opener);
    expect(await screen.findByText('over')).toBeInTheDocument();
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(2);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await vi.waitFor(() => expect(screen.queryByText('over')).not.toBeInTheDocument());
    // The sheet underneath is still open, and focus is back on the button that asked.
    expect(screen.getByRole('button', { name: 'open over' })).toBeInTheDocument();
    await vi.waitFor(() => expect(opener).toHaveFocus());
  });
});
