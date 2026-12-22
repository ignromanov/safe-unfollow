import { useTranslation } from 'react-i18next';

import { formatPassPrice, type PassPlan } from '@/lib/export/pro-plans';

const PASSES: readonly PassPlan[] = ['month', 'year'];

export interface ProPassPickerProps {
  plan: PassPlan;
  onChange: (plan: PassPlan) => void;
}

/**
 * Two tiles side by side on `card`, compact enough to stay pinned with the pay button.
 * Unselected: 1px `border`, dot ring in `muted-foreground`. Selected: the 2px gradient
 * outline from ProChip, dot in `brand-mid`; the light runs round the new tile once.
 * Label over price, price in the display face. Native radios, so arrow keys move the
 * selection and the group is a fieldset.
 */
export function ProPassPicker({ plan, onChange }: ProPassPickerProps) {
  const { t, i18n } = useTranslation('common');

  return (
    <fieldset className="grid min-w-0 grid-cols-2 gap-2">
      <legend className="sr-only">{t('pro.sheet.planLegend')}</legend>
      {PASSES.map(pass => (
        <label
          key={pass}
          className="flex min-h-14 min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border border-border bg-card px-3 py-1.5 [--pro-ground:var(--card)] has-[:checked]:pro-outline has-[:checked]:pro-run-once has-[:checked]:border-2 has-[:checked]:px-[11px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
        >
          <input
            type="radio"
            name="pro-pass"
            value={pass}
            checked={plan === pass}
            onChange={() => onChange(pass)}
            className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-muted-foreground outline-none checked:border-brand-mid checked:bg-[radial-gradient(circle,var(--brand-mid)_5px,transparent_5.5px)]"
          />
          <span className="flex min-w-0 grow flex-col">
            <span className="text-sm leading-5 font-semibold">{t(`pro.sheet.plan.${pass}`)}</span>
            <span className="font-display text-lg leading-6 font-extrabold tabular-nums">
              {formatPassPrice(pass, i18n.language)}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
