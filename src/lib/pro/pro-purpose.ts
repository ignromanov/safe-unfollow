import type { ProSheetSource } from '@/lib/export/pro-plans';

/**
 * What a Pro purchase is for, as the cards of the purchase flow word it. A new
 * ProSheetSource fails to compile here until it is mapped; a new purpose fails
 * every `Record<ProPurpose, ...>` that words it (the handoff and success copy).
 */
export type ProPurpose = 'export' | 'ads' | 'cleanup' | 'general';

const SOURCE_PURPOSE = {
  header: 'general',
  expired: 'general',
  export: 'export',
  ads: 'ads',
  quota: 'cleanup',
} as const satisfies Record<ProSheetSource, ProPurpose>;

/** The shield line names what stays in the browser, by what the purchase is for. */
export const HANDOFF_KEY = {
  export: 'pro.sheet.handoff.export',
  cleanup: 'pro.sheet.handoff.cleanup',
  ads: 'pro.sheet.handoff.ads',
  general: 'pro.sheet.handoff.general',
} as const satisfies Record<ProPurpose, string>;

export function proPurposeOf(source: ProSheetSource | null | undefined): ProPurpose {
  return source ? SOURCE_PURPOSE[source] : 'general';
}
