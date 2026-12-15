import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({}));

import { ActivatedBody } from '@/components/export/LicenseDialogBodies';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const KEY = '38b1460a-5104-4067-a91d-77b872934d51';

/**
 * The key opens the buyer's email, name and phone through Dodo's `activate`
 * (velum-cdpo, 2026-11-30: the key is copied, never shared), so the button may
 * put it on the clipboard and nowhere else, even where the Web Share API exists.
 */
describe('ActivatedBody key button', () => {
  const share = vi.fn().mockResolvedValue(undefined);
  const writeText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  const renderBody = () =>
    render(
      <Dialog open>
        <DialogContent>
          <ActivatedBody activatedKey={KEY} plan="month" purpose="export" />
        </DialogContent>
      </Dialog>
    );

  it('copies the key and never hands it to the share sheet', async () => {
    renderBody();

    fireEvent.click(screen.getByRole('button', { name: 'export.license.saveKey' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(KEY));
    expect(share).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'export.license.keyCopied' })).toBeInTheDocument();
  });

  it('lists export, cleanup queue, and ad-free benefits', () => {
    renderBody();

    expect(screen.getByText('export.license.itemExport')).toBeInTheDocument();
    expect(screen.getByText('export.license.itemCleanup')).toBeInTheDocument();
    expect(screen.getByText('export.license.itemAds')).toBeInTheDocument();
  });
});
