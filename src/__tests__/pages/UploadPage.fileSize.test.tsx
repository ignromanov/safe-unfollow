import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import uploadEN from '@/locales/en/upload.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

// The store drops the file's metadata when a parse fails, so the page has to remember the size
// itself. Its own file because the hook has to fail here, and the other page tests keep it idle.
const upload = vi.hoisted(() => ({ status: 'idle', parseWarnings: [] as unknown[] }));

vi.mock('react-i18next', () => createI18nMock({ ...wizardEN, ...uploadEN }));
vi.mock('@/lib/analytics', () => ({
  analytics: { uploadClick: vi.fn(), diagnosticErrorView: vi.fn(), linkClick: vi.fn() },
}));
vi.mock('@/hooks/useInstagramData', () => ({
  useInstagramData: () => ({
    uploadState: { status: upload.status, error: null, fileName: null },
    handleZipUpload: () => {
      upload.status = 'error';
      upload.parseWarnings = [
        { code: 'NOT_INSTAGRAM_EXPORT', message: 'Not an export', severity: 'error' },
      ];
      return Promise.reject(new Error('Not an export'));
    },
    handleClearData: vi.fn(),
    parseWarnings: upload.parseWarnings,
  }),
}));

import { Component as UploadPage } from '@/pages/UploadPage';

describe('UploadPage: the size of the file that failed', () => {
  it('reaches the error screen, which then mentions the other parts', async () => {
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <UploadPage />
      </MemoryRouter>
    );
    const part = new File(['x'], 'part-2.zip', { type: 'application/zip' });
    Object.defineProperty(part, 'size', { value: 2 * 1024 ** 3 });
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [part] },
    });

    expect(
      await screen.findByText(uploadEN.diagnostic.errors.NOT_INSTAGRAM_EXPORT.fixLarge)
    ).toBeInTheDocument();
  });
});
