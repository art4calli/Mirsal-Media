declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    ttq?: {
      load?: (id: string) => void;
      page?: () => void;
      track?: (event: string, data?: Record<string, unknown>) => void;
    };
  }
}

const loadedMetaIds = new Set<string>();
const loadedTikTokIds = new Set<string>();

export function sanitizeMetaPixelId(raw: string): string {
  const clean = raw.replace(/[^0-9]/g, '').trim();
  return clean.length >= 5 && clean.length <= 32 ? clean : '';
}

export function sanitizeTikTokPixelId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').trim();
  return clean.length >= 5 && clean.length <= 64 ? clean : '';
}

export function initPixels(metaPixelId: string, tiktokPixelId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const cleanMeta = sanitizeMetaPixelId(metaPixelId);
  if (cleanMeta && !loadedMetaIds.has(cleanMeta)) {
    loadedMetaIds.add(cleanMeta);
    if (!window.fbq) {
      const n = function (...args: unknown[]) {
        (n as unknown as { queue: unknown[] }).queue.push(args);
      } as unknown as ((...args: unknown[]) => void) & {
        push: (...args: unknown[]) => void;
        loaded: boolean;
        version: string;
        queue: unknown[];
      };
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      window.fbq = n;
      window._fbq = n;

      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
    window.fbq?.('init', cleanMeta);
    window.fbq?.('track', 'PageView');
  }

  const cleanTikTok = sanitizeTikTokPixelId(tiktokPixelId);
  if (cleanTikTok && !loadedTikTokIds.has(cleanTikTok)) {
    loadedTikTokIds.add(cleanTikTok);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(
      cleanTikTok,
    )}&lib=ttq`;
    script.onload = () => {
      window.ttq?.load?.(cleanTikTok);
      window.ttq?.page?.();
    };
    document.head.appendChild(script);
  }
}

export function trackPixelCustomEvent(
  eventName: 'ViewContent' | 'Contact',
  metaPixelId: string,
  tiktokPixelId: string,
  payload: Record<string, string>,
): void {
  if (typeof window === 'undefined') return;
  if (sanitizeMetaPixelId(metaPixelId) && window.fbq) {
    window.fbq('track', eventName, payload);
  }
  if (sanitizeTikTokPixelId(tiktokPixelId) && window.ttq?.track) {
    window.ttq.track(eventName, payload);
  }
}
