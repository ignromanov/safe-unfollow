export type ExportStepKey = 'openExport' | 'createExport' | 'dateRange' | 'startExport';

/** The four things to do inside Instagram, in the order the reader does them. */
export const EXPORT_STEPS: readonly ExportStepKey[] = [
  'openExport',
  'createExport',
  'dateRange',
  'startExport',
];

/** Meta's own "Export your information" page. In a browser it asks the reader to log in first. */
export const ACCOUNTS_CENTER_URL =
  'https://accountscenter.instagram.com/info_and_permissions/dyi/?entry_point=app_settings';

/** Opens the app, or a page with an "Open Instagram" button when the browser keeps the link. */
export const INSTAGRAM_APP_URL = 'https://www.instagram.com/';

export type GuideTarget =
  /** `null`: the guide opens with no step marked. */
  { kind: 'step'; step: ExportStepKey | null } | { kind: 'waiting' };

/**
 * Numbers mean the retired eight-step guide and nothing else: those links are already out in
 * docs, the FAQ and old messages. New links name the step, so `?step=3` has one reading.
 *
 * A Map, not an object: the key comes from the URL, and an object would answer `constructor`.
 */
const TARGET_BY_OLD_NUMBER: ReadonlyMap<string, GuideTarget> = new Map<string, GuideTarget>([
  ['1', { kind: 'step', step: 'openExport' }],
  ['2', { kind: 'step', step: 'createExport' }],
  ['3', { kind: 'step', step: 'createExport' }],
  ['4', { kind: 'step', step: 'dateRange' }],
  ['5', { kind: 'step', step: 'dateRange' }],
  ['6', { kind: 'step', step: 'dateRange' }],
  ['7', { kind: 'step', step: 'startExport' }],
  ['8', { kind: 'waiting' }],
]);

/** Reads the value of `?step=`. An unknown value still opens the guide, with no step marked. */
export function parseGuideStep(raw: string): GuideTarget {
  const old = TARGET_BY_OLD_NUMBER.get(raw);
  if (old) return old;
  return { kind: 'step', step: EXPORT_STEPS.find(step => step === raw) ?? null };
}

/** The number the reader sees next to the step, 1 to 4. */
export function exportStepNumber(step: ExportStepKey): number {
  return EXPORT_STEPS.indexOf(step) + 1;
}
