import { useTranslation } from 'react-i18next';

import { formatPassPrice, type PassPlan } from '@/lib/export/pro-plans';

const PASSES: readonly PassPlan[] = ['month', 'year'];

export interface ProPassPickerProps {
  plan: PassPlan;
  onChange: (plan: PassPlan) => void;
}

/**
 * PassPicker (design system): two 60px rows on `card`. Unselected: 1px `border`,
 * dot ring in `muted-foreground`. Selected: the 2px gradient outline from ProChip,
 * dot in `brand-mid`; the light runs round the new row once. Label 15px 700, price in the display face 17px 800. Native
 * radios, so arrow keys move the selection and the group is a fieldset.
 */
export function ProPassPicker({ plan, onChange }: ProPassPickerProps) {
  const { t, i18n } = useTranslation('common');

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{t('pro.sheet.planLegend')}</legend>
      {PASSES.map(pass => (
        <label
          key={pass}
          className="flex min-h-15 cursor-pointer items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2 [--pro-ground:var(--card)] has-[:checked]:pro-outline has-[:checked]:pro-run-once has-[:checked]:border-2 has-[:checked]:px-[15px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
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
            <span className="text-[15px] leading-5 font-bold">{t(`pro.sheet.plan.${pass}`)}</span>
            <span className="text-xs leading-[17px] text-muted-foreground">
              {t(pass === 'year' ? 'pro.sheet.plan.yearNote' : 'pro.sheet.plan.monthNote')}
            </span>
          </span>
          <span className="font-display shrink-0 text-[17px] font-extrabold tabular-nums">
            {formatPassPrice(pass, i18n.language)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
