export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Sends the address and nothing else: no title, no text, nothing about the reader. */
export async function shareUploadLink(url: string, preferShare: boolean): Promise<ShareResult> {
  if (preferShare && typeof navigator.share === 'function') {
    try {
      await navigator.share({ url });
      return 'shared';
    } catch (error) {
      // The reader closed the menu. Copying now would put a link they declined in their clipboard.
      if ((error as Error).name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
