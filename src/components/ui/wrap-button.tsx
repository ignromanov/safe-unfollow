import * as React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The base button is `whitespace-nowrap` at a fixed height: right for a one-word label,
// wrong for a translated one in a half-width grid cell, where it runs past the border.
// These let the label wrap and the button grow, while each size keeps its own floor.
const WRAP = 'h-auto min-w-0 whitespace-normal text-balance text-center leading-tight sm:h-auto';

const MIN_HEIGHT = {
  default: 'min-h-11 py-1.5 sm:min-h-10',
  sm: 'min-h-11 py-1.5 sm:min-h-9',
  lg: 'min-h-12 py-2',
} as const;

type WrapButtonProps = Omit<React.ComponentProps<typeof Button>, 'size'> & {
  size?: keyof typeof MIN_HEIGHT;
};

/**
 * A `Button` whose label may be longer than the space it gets: grid cells, side-by-side
 * pairs, anything holding translated copy. Use it wherever the width is not the label's own.
 *
 * Its own module, not a `Button` variant: `button.tsx` is in the entry chunk, and only
 * lazy pages need this.
 */
export const WrapButton = React.forwardRef<HTMLButtonElement, WrapButtonProps>(
  ({ size = 'default', className, ...props }, ref) => (
    <Button ref={ref} size={size} className={cn(WRAP, MIN_HEIGHT[size], className)} {...props} />
  )
);
WrapButton.displayName = 'WrapButton';
