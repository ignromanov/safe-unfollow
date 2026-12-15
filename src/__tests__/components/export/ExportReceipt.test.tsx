import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { ExportReceiptActions } from '@/components/export/ExportReceipt';

const d = resultsEN.export.dialog;

function renderActions(sample: boolean) {
  const handlers = { onAgain: vi.fn(), onUpgrade: vi.fn(), onDone: vi.fn() };
  render(<ExportReceiptActions sample={sample} {...handlers} />);
  return handlers;
}

describe('ExportReceiptActions', () => {
  it('should lead a sample with the upgrade and offer no "export again"', () => {
    renderActions(true);

    expect(screen.getByRole('button', { name: d.upgrade })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: d.again })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: d.done })).toBeInTheDocument();
  });

  it('should lead a whole file with "export again" and offer no upgrade', () => {
    renderActions(false);

    expect(screen.getByRole('button', { name: d.again })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: d.upgrade })).not.toBeInTheDocument();
  });

  it('should call onUpgrade once when the upgrade is pressed', async () => {
    const { onUpgrade, onAgain, onDone } = renderActions(true);

    await userEvent.setup().click(screen.getByRole('button', { name: d.upgrade }));

    expect(onUpgrade).toHaveBeenCalledTimes(1);
    expect(onAgain).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
