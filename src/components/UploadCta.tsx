import { ArrowRight } from 'lucide-react';

import { PrefixedLink, type PrefixedLinkProps } from '@/components/PrefixedLink';

/**
 * The house primary button, lifted from Hero.tsx rather than re-invented at a smaller size.
 *
 * `w-full sm:w-auto` is the same mobile rule the hero follows and matters more here: 85% of
 * traffic is a phone, and an inline-flex button at this label length wraps against the viewport
 * edge. --primary-foreground on --primary measures 5.00:1 light and 6.15:1 dark, so the button's
 * own label is the one thing on this page that is comfortably above AA.
 */
const CTA_CLASS =
  'cursor-pointer w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-8 md:px-10 py-4 text-base md:text-lg font-bold text-primary-foreground shadow-2xl shadow-primary/30 hover:scale-[1.02] active:scale-95 transition-all';

export function CtaLink({
  to,
  cta,
  label,
}: Pick<PrefixedLinkProps, 'to' | 'cta'> & { label: string }) {
  return (
    <PrefixedLink to={to} cta={cta} className={CTA_CLASS}>
      {label}
      <ArrowRight size={20} aria-hidden="true" className="rtl:rotate-180" />
    </PrefixedLink>
  );
}

interface UploadCardProps {
  to: string;
  label: string;
  text?: string;
  /** For a reader who has no ZIP yet. */
  otherwise?: { to: string; label: string };
}

/** The closing action of every article, where the reading ends. */
export function UploadCard({
  to,
  label,
  text = 'Drop in the ZIP Instagram sent you. Your file never leaves your browser.',
  otherwise,
}: UploadCardProps) {
  return (
    <div className="mt-14 rounded-4xl border border-border bg-card px-6 py-7 flex flex-wrap items-center justify-between gap-5">
      <div className="flex flex-col gap-1 max-w-sm">
        <span className="font-display text-xl font-extrabold tracking-tight">
          Ready to read your own list?
        </span>
        <span className="text-sm text-muted-foreground">{text}</span>
        {otherwise && (
          <PrefixedLink
            to={otherwise.to}
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-primary-strong underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
          >
            {otherwise.label}
          </PrefixedLink>
        )}
      </div>
      <CtaLink to={to} label={label} />
    </div>
  );
}
