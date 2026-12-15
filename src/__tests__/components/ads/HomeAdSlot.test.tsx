import { render, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/ads/loader', () => ({ pushAdSlot: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ analytics: { adSlotViewable: vi.fn() } }));

import { HomeAdSlot } from '@/components/ads/HomeAdSlot';

describe('HomeAdSlot', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders nothing, and reserves nothing, while the unit is unconfigured', () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '');

    const { container } = render(<HomeAdSlot />);

    expect(container.innerHTML).toBe('');
  });

  it('renders nothing without the publisher id, whatever the slot says', () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', '');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '444');

    const { container } = render(<HomeAdSlot />);

    expect(container.innerHTML).toBe('');
  });

  it('mounts the AdSense unit for the home slot inside a reserved box', async () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '444');

    const { container } = render(<HomeAdSlot />);

    const reserve = container.querySelector('[data-home-ad-reserve]') as HTMLElement;
    // The unit's code is fetched after hydration, so it arrives a tick later.
    const unit = await waitFor(() => {
      const node = reserve.querySelector('[data-ad-name="home"]');
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    // The box held open must cover the unit it holds open for, or the
    // reservation is decoration and the unit still shifts the page.
    const unitBox = unit.querySelector('[style*="min-height"]') as HTMLElement;
    expect(parseInt(reserve.style.minHeight, 10)).toBeGreaterThan(
      parseInt(unitBox.style.minHeight, 10)
    );
  });

  // The prerendered page is a server render: AdSlot is client-only and emits
  // nothing there, so without the reservation the unit would arrive after
  // hydration and push the HowTo section down by its full height.
  it('carries the reserved height into the prerendered HTML, with no ad in it', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '444');

    const html = renderToString(<HomeAdSlot />);

    expect(html).toContain('data-home-ad-reserve');
    expect(html).toMatch(/min-height:\s*312px/);
    expect(html).not.toContain('adsbygoogle');
    expect(html).not.toContain('data-ad-name');
  });

  // Inside the slot, so it shows only where an ad does; the reserve holds its
  // height as well, so its arrival after hydration cannot move the page.
  it('puts the Remove ads link inside the slot and reserves room for it', async () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '444');

    expect(renderToString(<HomeAdSlot />)).toMatch(/min-height:\s*360px/);

    const { container } = render(<HomeAdSlot />);

    const slot = await waitFor(() => {
      const node = container.querySelector('[data-ad-name="home"]');
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    const link = container.querySelector('[data-pro-hide]') as HTMLElement;
    expect(link).not.toBeNull();
    expect(slot.contains(link)).toBe(true);
  });
});
