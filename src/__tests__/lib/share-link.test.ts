import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { shareUploadLink } from '@/lib/share-link';

const URL_ = 'https://safeunfollow.app/id/upload';
const share = vi.fn();
const writeText = vi.fn();

describe('shareUploadLink', () => {
  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined);
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shares only the address', async () => {
    await expect(shareUploadLink(URL_, true)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledExactlyOnceWith({ url: URL_ });
  });

  it('copies nothing when the reader closes the share menu', async () => {
    share.mockRejectedValue(new DOMException('', 'AbortError'));
    await expect(shareUploadLink(URL_, true)).resolves.toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies when the share menu itself fails', async () => {
    share.mockRejectedValue(new DOMException('', 'NotAllowedError'));
    await expect(shareUploadLink(URL_, true)).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledExactlyOnceWith(URL_);
  });

  it('copies on a computer even where share exists', async () => {
    await expect(shareUploadLink(URL_, false)).resolves.toBe('copied');
    expect(share).not.toHaveBeenCalled();
  });

  it('copies on a phone whose browser has no share menu', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(shareUploadLink(URL_, true)).resolves.toBe('copied');
  });

  it('reports failure when neither works', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    await expect(shareUploadLink(URL_, false)).resolves.toBe('failed');
  });

  it('reports failure where the page has no clipboard, as on plain http', async () => {
    vi.stubGlobal('navigator', {});
    await expect(shareUploadLink(URL_, false)).resolves.toBe('failed');
  });
});
