import { expect, it, vi } from 'vitest';

vi.mock('@/lib/stats/core', () => ({ trackEvent: vi.fn() }));

import { trackEvent } from '@/lib/stats/core';
import { trackIncompleteExport } from '@/lib/stats/incomplete-export-events';

it.each(['view', 'guide', 'open_anyway'] as const)('sends %s and nothing else', action => {
  trackIncompleteExport(action);
  expect(trackEvent).toHaveBeenLastCalledWith('incomplete_export_screen', { action });
});
