import { describe, expect, it, vi } from 'vitest';

import { Header } from '@/components/Header';
import { fireEvent, renderWithRouter, screen } from '@/__tests__/test-utils';
import commonEN from '@/locales/en/common.json';

vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));
vi.mock('@/lib/analytics', () => ({
  analytics: { themeToggle: vi.fn(), clearData: vi.fn(), errorBoundary: vi.fn() },
}));
vi.mock('@/components/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));
// The lazy chunk behind Delete fails to load: offline, or a deploy removed it.
vi.mock('@/components/ClearDataDialog', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

describe('Header delete when the dialog chunk fails to load', () => {
  it('keeps the page and says the data was not deleted', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderWithRouter(<Header hasData={true} />);

    fireEvent.click(screen.getByText(commonEN.buttons.delete).closest('button')!);

    expect(await screen.findByRole('alert')).toHaveTextContent(commonEN.header.clearDataFailed);
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});
