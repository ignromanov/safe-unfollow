import { describe, expect, it } from 'vitest';

import { EXPORT_STEPS, exportStepNumber, parseGuideStep } from '@/config/export-steps';

describe('parseGuideStep', () => {
  it.each([
    ['1', 'openExport'],
    ['2', 'createExport'],
    ['3', 'createExport'],
    ['4', 'dateRange'],
    ['5', 'dateRange'],
    ['6', 'dateRange'],
    ['7', 'startExport'],
  ] as const)('keeps the old link ?step=%s working', (raw, step) => {
    expect(parseGuideStep(raw)).toEqual({ kind: 'step', step });
  });

  it('sends the old step 8 to the waiting block', () => {
    expect(parseGuideStep('8')).toEqual({ kind: 'waiting' });
  });

  it.each(EXPORT_STEPS)('reads the step name %s', step => {
    expect(parseGuideStep(step)).toEqual({ kind: 'step', step });
  });

  it.each(['0', '9', '-1', '3.5', '', 'abc', 'constructor', '__proto__'])(
    'opens the guide with no step marked for %j',
    raw => {
      expect(parseGuideStep(raw)).toEqual({ kind: 'step', step: null });
    }
  );
});

describe('exportStepNumber', () => {
  it('numbers the steps 1 to 4', () => {
    expect(EXPORT_STEPS.map(exportStepNumber)).toEqual([1, 2, 3, 4]);
  });
});
