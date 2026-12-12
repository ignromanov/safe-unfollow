const EMBEDDED_BROWSER_PATTERN =
  /Instagram|FBAN|FBAV|FB_IAB|FBIOS|\bThreads\b|\bBarcelona\b|TikTok|BytedanceWebview|musical_ly|Telegram|\bTwitter\b|TwitterAndroid|Snapchat|LinkedInApp|MicroMessenger|\bLine\/|;\s*wv\)/i;

const IOS_DEVICE_PATTERN = /\b(?:iPhone|iPad|iPod)\b/i;
const IOS_STANDALONE_BROWSER_PATTERN = /(?:Safari|CriOS|FxiOS|EdgiOS|OPiOS)\//i;

/**
 * Detects embedded in-app WebViews (Instagram, Facebook, TikTok, Threads,
 * Telegram, Android WebView, and bare iOS WKWebViews) where tapping an
 * `https://instagram.com/...` link stays trapped inside the WebView instead of
 * handing off to the native Instagram app.
 */
export function isEmbeddedInAppBrowser(userAgent: string): boolean {
  if (!userAgent) return false;
  if (EMBEDDED_BROWSER_PATTERN.test(userAgent)) return true;

  return (
    IOS_DEVICE_PATTERN.test(userAgent) &&
    /AppleWebKit/i.test(userAgent) &&
    !IOS_STANDALONE_BROWSER_PATTERN.test(userAgent)
  );
}

/**
 * Detects iOS and iPadOS devices (including iPadOS 13+ desktop-mode Safari,
 * which reports a `Macintosh` UA alongside `navigator.maxTouchPoints > 1`).
 */
export function isIOSDevice(userAgent: string, maxTouchPoints?: number): boolean {
  if (!userAgent || /Windows Phone/i.test(userAgent)) return false;
  if (IOS_DEVICE_PATTERN.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && (maxTouchPoints ?? 0) > 1;
}
