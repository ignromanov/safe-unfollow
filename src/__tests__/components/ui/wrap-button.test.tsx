import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { WrapButton } from '@/components/ui/wrap-button';

describe('WrapButton', () => {
  it.each([
    ['default', 'sm:min-h-10'],
    ['sm', 'sm:min-h-9'],
    ['lg', 'min-h-12'],
  ] as const)('size %s wraps its label and keeps that size as a floor', (size, floor) => {
    render(<WrapButton size={size}>Ничего не изменилось</WrapButton>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('whitespace-normal');
    expect(button.className).not.toContain('whitespace-nowrap');
    expect(button.className).toContain('h-auto');
    expect(button.className).toContain('min-w-0');
    expect(button.className).toContain(floor);
    expect(button.className).not.toMatch(/(?:^|\s)h-(?:9|10|11|12)(?:\s|$)/);
  });

  it('lets the caller override alignment and padding', () => {
    render(<WrapButton className="text-start py-2.5">Label</WrapButton>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('text-start');
    expect(button.className).not.toContain('text-center');
    expect(button.className).toContain('py-2.5');
    expect(button.className).not.toContain('py-1.5');
  });
});
