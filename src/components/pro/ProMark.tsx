import { cn } from '@/lib/utils';

export interface ProMarkProps {
  /** Outline = Pro you can get; filled = Pro that is yours (design system: ProChip). */
  variant?: 'outline' | 'filled';
  className?: string;
}

/**
 * The one sign for Pro: Lucide `sparkles` in the brand gradient, drawn by the
 * `pro-mark` CSS mask in styles.css (the header chip and "Remove ads" sit in the
 * entry chunk, where an SVG component would cost bytes on every page). Always
 * decorative: the word "Pro" sits beside it.
 */
export function ProMark({ variant = 'outline', className }: ProMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('pro-mark size-[18px]', variant === 'filled' && 'pro-mark-filled', className)}
    />
  );
}
