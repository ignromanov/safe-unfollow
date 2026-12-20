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
