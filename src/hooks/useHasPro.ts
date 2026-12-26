import { useEdition } from '@/hooks/useEdition';
import { useProExport } from '@/hooks/useProExport';

/** Whether Pro features are open here: a paid pass, or a build on this computer that sells none. */
export function useHasPro(): boolean {
  const { isUnlocked } = useProExport();
  const edition = useEdition();
  return isUnlocked || edition === 'local';
}
