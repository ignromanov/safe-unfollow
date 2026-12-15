import { beforeEach, describe, expect, it, vi } from 'vitest';

const enqueueEvent = vi.fn();
vi.mock('@/lib/stats/queue', () => ({
  enqueueEvent: (name: string, data?: unknown) => enqueueEvent(name, data),
}));

import { proTelemetry } from '@/lib/stats/pro-events';

describe('proTelemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queues a tap on a grey "soon" row with its feature', () => {
    proTelemetry.featureInterest('smart_lists');

    expect(enqueueEvent).toHaveBeenCalledTimes(1);
    expect(enqueueEvent).toHaveBeenCalledWith('pro_feature_interest', { feature: 'smart_lists' });
  });

  it('queues the opening of the "soon" list with the way in only', () => {
    proTelemetry.soonExpand('quota');

    expect(enqueueEvent).toHaveBeenCalledTimes(1);
    expect(enqueueEvent).toHaveBeenCalledWith('pro_soon_expand', { source: 'quota' });
  });

  it('queues a pass choice', () => {
    proTelemetry.planSelect('year');

    expect(enqueueEvent).toHaveBeenCalledWith('pro_plan_select', { plan: 'year' });
  });

  // export_format, not format: upload events use `format` for the archive's
  // shape, so one key would mean two things in event_data.
  it('queues the export format with whether the export was unlocked', () => {
    proTelemetry.exportFormatSelect('csv', false);

    expect(enqueueEvent).toHaveBeenCalledWith('export_format_select', {
      export_format: 'csv',
      unlocked: false,
    });
  });

  it('sends a first Pro visit with no days bucket — absent means not measured', () => {
    proTelemetry.visit('month');

    expect(enqueueEvent).toHaveBeenCalledWith('pro_visit', { plan: 'month' });
  });

  it('sends a returning Pro visit with its days bucket', () => {
    proTelemetry.visit('lifetime', '2-3');

    expect(enqueueEvent).toHaveBeenCalledWith('pro_visit', {
      plan: 'lifetime',
      days_since_last: '2-3',
    });
  });
});
