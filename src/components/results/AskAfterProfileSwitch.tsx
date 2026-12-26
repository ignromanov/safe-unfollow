import { BellOff, BellRing } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Switch } from '@/components/ui/switch';

/**
 * The return question after list profiles, as a setting the reader can see in both states. Off
 * lasts until local midnight, the same pause the sheet's "Don't ask again today" sets.
 */
export function AskAfterProfileSwitch({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  const { t } = useTranslation('results');
  const labelId = useId();
  const Icon = on ? BellRing : BellOff;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs leading-snug">
        <p id={labelId} className="font-medium text-foreground">
          {t('cleanup.invite.askLabel')}
        </p>
        {!on && <p className="text-muted-foreground">{t('cleanup.invite.askOffUntil')}</p>}
      </div>
      <Switch checked={on} onCheckedChange={onChange} aria-labelledby={labelId} />
    </div>
  );
}
