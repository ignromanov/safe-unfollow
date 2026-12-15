import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AnswerButton } from '@/components/cleanup/cleanup-ui';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('cleanup layout', () => {
  it('a stacked answer puts its icon above the label, so a wrapped neighbour cannot push it aside', () => {
    render(<AnswerButton action="gone" size="sm" stacked onClick={() => {}} />);
    expect(screen.getByRole('button').className).toContain('flex-col');
  });

  it('an unstacked answer keeps its icon inside the label, so a wrapped label carries it along', () => {
    render(<AnswerButton action="gone" size="sm" onClick={() => {}} />);
    const button = screen.getByRole('button');
    expect(button.className).not.toContain('flex-col');
    const icon = button.querySelector('svg');
    expect(icon?.parentElement).not.toBe(button);
    expect(icon?.parentElement).toHaveTextContent('cleanup.actions.accountGone');
  });

  it.each(['default', 'sm', 'lg'] as const)(
    'an answer button of size %s wraps a long label instead of overflowing',
    size => {
      render(<AnswerButton action="gone" size={size} onClick={() => {}} />);
      const button = screen.getByRole('button');
      expect(button.className).toContain('whitespace-normal');
      expect(button.className).toContain('h-auto');
      expect(button.className).toContain('min-w-0');
      expect(button.className).not.toContain('whitespace-nowrap');
    }
  );

  it('the page wrappers add no horizontal padding of their own (Layout main already has px-4)', async () => {
    const { readFileSync } = await import('node:fs');
    for (const file of [
      'src/pages/CleanupPage.tsx',
      'src/components/cleanup/CleanupQueueSection.tsx',
    ]) {
      const src = readFileSync(file, 'utf8');
      expect(src).toMatch(/mx-auto w-full max-w-xl[^"]*"/);
      expect(src).not.toMatch(/max-w-xl[^"]*\bpx-4\b/);
    }
  });
});
