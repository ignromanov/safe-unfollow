import { Skeleton } from '@/components/ui/skeleton';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('Skeleton', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should render a hidden, marked block', () => {
    const { container } = render(<Skeleton className="h-4 w-10" data-testid="sk" />);
    const el = container.firstElementChild as HTMLElement;

    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.hasAttribute('data-skeleton')).toBe(true);
    expect(el.classList.contains('skeleton')).toBe(true);
    expect(el.classList.contains('h-4')).toBe(true);
    expect(el.getAttribute('data-testid')).toBe('sk');
  });

  it('should phase-lock to a shared clock', () => {
    vi.spyOn(performance, 'now').mockReturnValue(4000);

    const { container } = render(<Skeleton />);
    const el = container.firstElementChild as HTMLElement;

    expect(el.style.animationDelay).toBe('-800ms');
  });

  it('should carry no text', () => {
    const { container } = render(<Skeleton />);

    expect(container.textContent).toBe('');
  });
});
