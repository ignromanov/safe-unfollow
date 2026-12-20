import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';
import { ACCOUNTS_CENTER_URL } from '@/config/export-steps';

vi.mock('react-i18next', () => createI18nMock(wizardEN));

vi.mock('@/lib/analytics', () => ({ analytics: { linkClick: vi.fn() } }));

import { UploadGuideBlock } from '@/components/upload/UploadGuideBlock';
import { analytics } from '@/lib/analytics';

const { entry, guide } = wizardEN;

describe('UploadGuideBlock', () => {
  const onMetaLink = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    render(<UploadGuideBlock onMetaLink={onMetaLink} />);
  });

  it('names both paths, because this page is prerendered before the device is known', () => {
    // Four steps, then the finish row with our address.
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(within(rows[0]).getByText(guide.path.info)).toBeInTheDocument();
    expect(
      within(rows[0]).getByText(guide.steps.openExport.web.split(' › ')[0])
    ).toBeInTheDocument();
  });

  it('keeps one link, to the Meta page, and reports the tap once', async () => {
    const cta = screen.getByRole('link');
    expect(cta).toHaveAccessibleName(expect.stringContaining(guide.openMeta));
    expect(cta).toHaveAttribute('href', ACCOUNTS_CENTER_URL);
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', expect.stringContaining('noopener'));

    await userEvent.click(cta);

    expect(onMetaLink).toHaveBeenCalledTimes(1);
    expect(analytics.linkClick).toHaveBeenCalledExactlyOnceWith('meta_accounts');
  });

  it('keeps the two highest-CTR messages and the time cost', () => {
    for (const line of [...Object.values(entry.trust), ...Object.values(entry.timeCost)]) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
  });

  it('heads the section at level 2: UploadZone owns the page heading', () => {
    expect(screen.getByRole('heading', { level: 2, name: entry.title })).toBeInTheDocument();
  });
});
