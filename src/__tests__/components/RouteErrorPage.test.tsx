import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RouteErrorPage } from '@/components/RouteErrorPage';
import { analytics } from '@/lib/analytics';
import { isStaleChunkReloadPending } from '@/lib/stale-chunk-recovery';

vi.mock('@/lib/stale-chunk-recovery', () => ({ isStaleChunkReloadPending: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ analytics: { routeError: vi.fn() } }));

const MESSAGE = 'Failed to fetch dynamically imported module: /assets/UploadPage-x.js';

// Thrown from render rather than from `lazy`: both land on errorElement, and
// react-router's lazy navigation builds a Request that jsdom's AbortSignal breaks.
function DeadChunk(): never {
  throw new Error(MESSAGE);
}

function renderWithDeadChunk() {
  const router = createMemoryRouter([
    { path: '/', element: <DeadChunk />, errorElement: <RouteErrorPage /> },
  ]);
  return render(<RouterProvider router={router} />);
}

describe('RouteErrorPage on a dead route chunk', () => {
  beforeEach(() => {
    vi.mocked(analytics.routeError).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('shows the error and a reload button when no reload is coming', async () => {
    vi.mocked(isStaleChunkReloadPending).mockReturnValue(false);
    renderWithDeadChunk();

    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });

  it('stays quiet while the recovery reload is on its way, and still reports the error', async () => {
    vi.mocked(isStaleChunkReloadPending).mockReturnValue(true);
    renderWithDeadChunk();

    await vi.waitFor(() => expect(analytics.routeError).toHaveBeenCalledWith(-1, MESSAGE));
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });
});
