import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import uploadEN from '@/locales/en/upload.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(uploadEN));

import { RequestQuestion } from '@/components/upload/RequestQuestion';

const { question } = uploadEN;
const handlers = { onConfirm: vi.fn(), onNotYet: vi.fn(), onClose: vi.fn() };

describe('RequestQuestion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    render(<RequestQuestion open {...handlers} />);
  });

  it('is named by the question', () => {
    expect(screen.getByRole('dialog', { name: question.title })).toBeInTheDocument();
  });

  // A lost reader taps the bigger button; neither answer may be the bigger one.
  it('offers the two answers as identical outlined buttons', () => {
    const yes = screen.getByRole('button', { name: question.confirm });
    const notYet = screen.getByRole('button', { name: question.notYet });
    expect(yes.className).toBe(notYet.className);
    expect(yes).toHaveClass('border');
    expect(yes).not.toHaveClass('bg-primary');
    expect(yes.className).not.toMatch(/transition-all/);
  });

  it('shows Pip beside the question, whole and silent', () => {
    const pip = screen.getByRole('dialog').querySelector('img');
    expect(pip).toHaveAttribute('src', '/pip-question.webp');
    expect(pip).toHaveAttribute('alt', '');
    expect(pip).toHaveAttribute('width', '88');
    expect(pip).toHaveAttribute('height', '88');
  });

  it.each([
    [question.confirm, 'onConfirm'],
    [question.notYet, 'onNotYet'],
  ] as const)('"%s" answers once and is not also a dismissal', async (name, handler) => {
    await userEvent.click(screen.getByRole('button', { name }));
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape without answering', async () => {
    await userEvent.keyboard('{Escape}');
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(handlers.onConfirm).not.toHaveBeenCalled();
    expect(handlers.onNotYet).not.toHaveBeenCalled();
  });
});
