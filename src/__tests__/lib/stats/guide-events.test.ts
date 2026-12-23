import { beforeEach, describe, expect, it, vi } from 'vitest';

const enqueueEvent = vi.fn();
vi.mock('@/lib/stats/queue', () => ({
  enqueueEvent: (name: string, data?: unknown) => enqueueEvent(name, data),
}));

import { guideTelemetry } from '@/lib/stats/guide-events';

describe('guideTelemetry.close', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queues the way in, the way out and a time range, and nothing else', () => {
    guideTelemetry.close('zone', 'instagram_app', 12_345);

    expect(enqueueEvent).toHaveBeenCalledExactlyOnceWith('guide_close', {
      source: 'zone',
      via: 'instagram_app',
      open_for: '10-29',
    });
  });

  it.each([
    [0, '0-2'],
    [2_999, '0-2'],
    [3_000, '3-9'],
    [9_999, '3-9'],
    [10_000, '10-29'],
    [29_999, '10-29'],
    [30_000, '30-59'],
    [59_999, '30-59'],
    [60_000, '60+'],
    [3_600_000, '60+'],
  ])('puts %i ms in the range %s', (openMs, range) => {
    guideTelemetry.close('url', 'back', openMs);

    expect(enqueueEvent).toHaveBeenCalledWith(
      'guide_close',
      expect.objectContaining({ open_for: range })
    );
  });
});
