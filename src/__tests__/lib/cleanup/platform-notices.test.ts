import { describe, expect, it } from 'vitest';

import { isEmbeddedInAppBrowser, isIOSDevice } from '@/lib/cleanup/platform-notices';

describe('platform-notices', () => {
  describe('isEmbeddedInAppBrowser', () => {
    it('detects Instagram, Facebook, TikTok, Threads, Telegram, and Android WebView user agents', () => {
      const embeddedUAs = [
        // Instagram iOS
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 325.0.0.29.95 (iPhone15,2; iOS 17_4; en_US)',
        // Instagram Android
        'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240405.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Instagram 326.0.0.42.90 Android',
        // Facebook iOS (FBAN/FBIOS)
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F79 [FBAN/FBIOS;FBAV/465.0.0.43.109;FBBV/601234567]',
        // TikTok iOS / BytedanceWebview
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.2.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en BytedanceWebview/d8a21c6',
        // Threads (Barcelona / Threads)
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Barcelona 325.0.0.31.90',
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 Threads 325.0.0',
        // Telegram Android & bare iOS WKWebView
        'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 Telegram-Android/10.12.0',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      ];

      for (const ua of embeddedUAs) {
        expect(isEmbeddedInAppBrowser(ua)).toBe(true);
      }
    });

    it('returns false for standalone Mobile Safari, Chrome on iOS/Android, and desktop browsers', () => {
      const standaloneUAs = [
        // Mobile Safari on iPhone
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        // Chrome on iOS (CriOS)
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1',
        // Chrome on Android
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.113 Mobile Safari/537.36',
        // Safari on iPadOS desktop-class UA
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        // Desktop Chrome on macOS
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        '',
      ];

      for (const ua of standaloneUAs) {
        expect(isEmbeddedInAppBrowser(ua)).toBe(false);
      }
    });
  });

  describe('isIOSDevice', () => {
    it('detects iPhone, iPod, and classic iPad user agents', () => {
      expect(
        isIOSDevice(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
        )
      ).toBe(true);
      expect(
        isIOSDevice(
          'Mozilla/5.0 (iPad; CPU OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'
        )
      ).toBe(true);
      expect(
        isIOSDevice(
          'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15'
        )
      ).toBe(true);
    });

    it('detects iPadOS desktop-mode Safari via maxTouchPoints > 1 while excluding real Macs and Android', () => {
      const macSafariUA =
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
      const androidUA =
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.113 Mobile Safari/537.36';

      expect(isIOSDevice(macSafariUA, 5)).toBe(true);
      expect(isIOSDevice(macSafariUA, 0)).toBe(false);
      expect(isIOSDevice(macSafariUA)).toBe(false);
      expect(isIOSDevice(androidUA, 5)).toBe(false);
      expect(isIOSDevice('', 5)).toBe(false);
    });
  });
});
