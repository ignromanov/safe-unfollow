import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

type SwitchProps = Omit<ComponentProps<'button'>, 'onChange' | 'role' | 'type'> & {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
};

/** A binary setting: `role="switch"`, the label comes from the caller (`aria-labelledby`). */
function Switch({ checked, onCheckedChange, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="switch"
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-colors outline-none after:absolute after:-inset-2.5 after:content-[''] focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation",
        checked ? 'bg-primary' : 'bg-muted-foreground/60',
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          'block size-5 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none',
          checked ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
        )}
      />
    </button>
  );
}

export { Switch };
