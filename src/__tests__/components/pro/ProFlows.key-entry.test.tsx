import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * v1.8 · 06: "Already purchased?" keeps the sheet up, its link busy, until the key
 * dialog's chunk is here; switching first left a blank screen for as long as it took.
 */
const chunk = vi.hoisted(() => ({ gate: Promise.resolve(), fail: false }));

vi.mock('@/components/pro/ProSheet', () => ({
  ProSheet: (props: { onManualEntry: () => void; manualEntry?: string }) => (
    <div role="dialog" aria-label={`sheet ${props.manualEntry ?? 'idle'}`}>
      <button onClick={props.onManualEntry}>manual</button>
    </div>
  ),
}));
vi.mock('@/components/pro/ProStatusDialog', () => ({ ProStatusDialog: () => null }));
vi.mock('@/lib/export/export-resume', () => ({ forgetExportModal: vi.fn() }));
vi.mock('@/lib/stats', () => ({ analytics: { proHeaderClick: vi.fn() } }));

async function renderFresh() {
  vi.resetModules();
  // doMock, not a hoisted vi.mock: a hoisted factory's result survives resetModules.
  vi.doMock('@/components/export/LicenseDialog', async () => {
    await chunk.gate;
    if (chunk.fail) throw new Error('Failed to fetch dynamically imported module');
    return { LicenseDialog: () => <div role="dialog" aria-label="license" /> };
  });
  const { ProFlows } = await import('@/components/pro/ProFlows');
  render(<ProFlows request={{ kind: 'sheet', source: 'header' }} onDone={vi.fn()} />);
}

describe('ProFlows key entry', () => {
  beforeEach(() => {
    chunk.gate = Promise.resolve();
    chunk.fail = false;
  });

  it('keeps the sheet up with the link busy until the key dialog has loaded', async () => {
    let release: () => void = () => {};
    chunk.gate = new Promise(resolve => {
      release = resolve;
    });
    await renderFresh();

    await userEvent.setup().click(screen.getByRole('button', { name: 'manual' }));
    expect(screen.getByRole('dialog', { name: 'sheet loading' })).toBeInTheDocument();

    await act(async () => release());
    expect(await screen.findByRole('dialog', { name: 'license' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /^sheet/ })).toBeNull();
  });

  it('stays on the sheet and says so when the key dialog does not load', async () => {
    chunk.fail = true;
    await renderFresh();

    await userEvent.setup().click(screen.getByRole('button', { name: 'manual' }));

    expect(await screen.findByRole('dialog', { name: 'sheet failed' })).toBeInTheDocument();
  });
});
