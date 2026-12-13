import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError } from '../firebase';
import { OperationType } from './firestoreErrors';
import { DEFAULT_TRANSLATIONS } from './i18n';
import { extractGoogleDriveFileId } from './mediaParser';
import {
  AccessControl,
  ChannelIconType,
  ChannelItem,
  EMPTY_GEMINI_USAGE,
  GeminiUsageStats,
  SiteSettings,
  SiteTranslations,
  SocialChannels,
} from '../types/mediaLink';

const SITE_DOC_PATH = 'settings/site';
const ACCESS_DOC_PATH = 'settings/access';

export const EMPTY_CHANNELS: SocialChannels = {
  whatsapp: '',
  line: '',
  telegram: '',
  instagram: '',
  tiktok: '',
  facebook: '',
  phone: '',
  website: '',
};

export const DEFAULT_CHANNEL_ITEMS: ChannelItem[] = [
  { id: 'ch_line', name: 'LINE', iconType: 'line', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_whatsapp', name: 'WhatsApp', iconType: 'whatsapp', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_youtube', name: 'YouTube', iconType: 'youtube', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_telegram', name: 'Telegram', iconType: 'telegram', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_instagram', name: 'Instagram', iconType: 'instagram', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_tiktok', name: 'TikTok', iconType: 'tiktok', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_facebook', name: 'Facebook', iconType: 'facebook', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_phone', name: 'Phone', iconType: 'phone', iconUrl: '', url: '', fallbackUrl: '' },
  { id: 'ch_website', name: 'Website', iconType: 'website', iconUrl: '', url: '', fallbackUrl: '' },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandTitle: 'مِرسال',
  brandDescription: '',
  logoUrl: '',
  metaPixelId: '',
  tiktokPixelId: '',
  channels: { ...EMPTY_CHANNELS },
  channelItems: DEFAULT_CHANNEL_ITEMS.map((item) => ({ ...item })),
  translations: {
    ar: { ...DEFAULT_TRANSLATIONS.ar },
    en: { ...DEFAULT_TRANSLATIONS.en },
    th: { ...DEFAULT_TRANSLATIONS.th },
  },
  geminiUsage: { ...EMPTY_GEMINI_USAGE },
};

export function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function toNonNegInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(1_000_000_000, Math.floor(num));
}

export function sanitizeGeminiUsage(raw: unknown): GeminiUsageStats {
  const todayKey = getUtcDayKey();
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const storedDay = String(obj.dayKey ?? '').slice(0, 16);
  const isSameDay = storedDay === todayKey;

  const rawLast = Number(obj.lastUsedAt);
  const lastUsedAt =
    Number.isFinite(rawLast) && rawLast >= 0 && rawLast <= 9_999_999_999_999
      ? Math.floor(rawLast)
      : 0;

  return {
    dayKey: todayKey,
    dailyRequests: isSameDay ? toNonNegInt(obj.dailyRequests) : 0,
    dailyTokens: isSameDay ? toNonNegInt(obj.dailyTokens) : 0,
    totalRequests: toNonNegInt(obj.totalRequests),
    totalTokens: toNonNegInt(obj.totalTokens),
    lastUsedAt,
  };
}

export function mergeGeminiUsage(
  current: GeminiUsageStats | undefined,
  tokensUsed: number,
  requestsIncrement: number = 1,
): GeminiUsageStats {
  const base = sanitizeGeminiUsage(current);
  const cleanTokens = toNonNegInt(tokensUsed);
  const cleanReqs = toNonNegInt(requestsIncrement);
  return {
    dayKey: base.dayKey,
    dailyRequests: base.dailyRequests + cleanReqs,
    dailyTokens: base.dailyTokens + cleanTokens,
    totalRequests: base.totalRequests + cleanReqs,
    totalTokens: base.totalTokens + cleanTokens,
    lastUsedAt: Date.now(),
  };
}

function sanitizeTranslationBranch(
  raw: unknown,
  fallback: Record<string, string>,
): Record<string, string> {
  const result: Record<string, string> = { ...fallback };
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(fallback)) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      result[key] = val.trim().slice(0, 300);
    }
  }
  return result;
}

export function normalizeChannelValue(key: ChannelIconType, raw: string): string {
  const val = raw.trim().slice(0, 512);
  if (!val) return '';

  if (key === 'phone') {
    if (/^tel:[+0-9\-\s()]+$/i.test(val)) return val;
    const digitsOnly = val.replace(/[^+0-9\-\s()]/g, '').trim();
    return digitsOnly ? `tel:${digitsOnly}` : '';
  }

  if (key === 'whatsapp') {
    if (/^https?:\/\//i.test(val)) return val;
    const digits = val.replace(/[^0-9]/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }

  if (key === 'line') {
    if (/^https?:\/\//i.test(val)) return val;
    if (/^[@~][a-zA-Z0-9._-]+$/.test(val)) {
      return `https://line.me/ti/p/${val}`;
    }
    if (/^[a-zA-Z0-9._-]+$/.test(val)) {
      return `https://line.me/ti/p/~${val}`;
    }
  }

  if (/^https?:\/\//i.test(val)) return val;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) return `https://${val}`;
  return '';
}

export function normalizeLogoUrl(raw: string): string {
  const val = raw.trim().slice(0, 2048);
  if (!val) return '';
  const driveId = extractGoogleDriveFileId(val);
  if (driveId) return `/api/media/thumb/${driveId}.jpg`;
  if (/^https?:\/\//i.test(val) || /^\/[a-zA-Z0-9_./-]+$/.test(val)) {
    return val;
  }
  return '';
}

function normalizeOptionalUrl(raw: string): string {
  const val = raw.trim().slice(0, 2048);
  if (!val) return '';
  if (/^https?:\/\//i.test(val) || /^\/[a-zA-Z0-9_./-]+$/.test(val)) {
    return val;
  }
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) {
    return `https://${val}`;
  }
  return '';
}

const VALID_ICON_TYPES: ReadonlySet<ChannelIconType> = new Set([
  'whatsapp',
  'line',
  'telegram',
  'youtube',
  'instagram',
  'tiktok',
  'facebook',
  'x',
  'phone',
  'website',
  'custom',
]);

function sanitizeChannelId(raw: unknown, fallbackIndex: number): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);
  return cleaned || `ch_${fallbackIndex + 1}`;
}

export function sanitizeChannelItems(raw: unknown): ChannelItem[] {
  if (!Array.isArray(raw)) return [];
  const list: ChannelItem[] = [];
  for (let i = 0; i < raw.length && list.length < 20; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawIcon = String(obj.iconType ?? 'website') as ChannelIconType;
    const iconType: ChannelIconType = VALID_ICON_TYPES.has(rawIcon) ? rawIcon : 'custom';
    list.push({
      id: sanitizeChannelId(obj.id, i),
      name: String(obj.name ?? '').trim().slice(0, 50),
      iconType,
      iconUrl: normalizeLogoUrl(String(obj.iconUrl ?? '')),
      url: normalizeChannelValue(iconType, String(obj.url ?? '')),
      fallbackUrl: normalizeOptionalUrl(String(obj.fallbackUrl ?? '')),
    });
  }
  return list;
}

function deriveLegacyChannelsMap(items: ChannelItem[], fallbackMap?: SocialChannels): SocialChannels {
  const findFirst = (type: ChannelIconType) =>
    items.find((x) => x.iconType === type && x.url)?.url || '';

  return {
    whatsapp: findFirst('whatsapp') || fallbackMap?.whatsapp || '',
    line: findFirst('line') || fallbackMap?.line || '',
    telegram: findFirst('telegram') || fallbackMap?.telegram || '',
    instagram: findFirst('instagram') || fallbackMap?.instagram || '',
    tiktok: findFirst('tiktok') || fallbackMap?.tiktok || '',
    facebook: findFirst('facebook') || fallbackMap?.facebook || '',
    phone: findFirst('phone') || fallbackMap?.phone || '',
    website: findFirst('website') || fallbackMap?.website || '',
  };
}

function migrateChannelsMapToItems(ch: SocialChannels): ChannelItem[] {
  const base = DEFAULT_CHANNEL_ITEMS.map((item) => ({ ...item }));
  return base.map((item) => {
    if (item.iconType in ch) {
      const legacyVal = ch[item.iconType as keyof SocialChannels] || '';
      return { ...item, url: legacyVal };
    }
    return item;
  });
}

function mapSiteDoc(data: Record<string, unknown>): SiteSettings {
  const rawChannels = (data.channels as Record<string, unknown>) || {};
  const legacyChannels: SocialChannels = {
    whatsapp: String(rawChannels.whatsapp ?? ''),
    line: String(rawChannels.line ?? ''),
    telegram: String(rawChannels.telegram ?? ''),
    instagram: String(rawChannels.instagram ?? ''),
    tiktok: String(rawChannels.tiktok ?? ''),
    facebook: String(rawChannels.facebook ?? ''),
    phone: String(rawChannels.phone ?? ''),
    website: String(rawChannels.website ?? ''),
  };

  const hasCustomItems = Array.isArray(data.channelItems);
  const channelItems = hasCustomItems
    ? sanitizeChannelItems(data.channelItems)
    : migrateChannelsMapToItems(legacyChannels);

  const rawTr = (data.translations as Record<string, unknown>) || {};
  const translations: SiteTranslations = {
    ar: sanitizeTranslationBranch(rawTr.ar, DEFAULT_TRANSLATIONS.ar),
    en: sanitizeTranslationBranch(rawTr.en, DEFAULT_TRANSLATIONS.en),
    th: sanitizeTranslationBranch(rawTr.th, DEFAULT_TRANSLATIONS.th),
  };

  return {
    brandTitle: String(data.brandTitle || 'مِرسال').trim() || 'مِرسال',
    brandDescription: String(data.brandDescription ?? '').trim(),
    logoUrl: String(data.logoUrl ?? '').trim(),
    metaPixelId: String(data.metaPixelId ?? '').replace(/[^0-9]/g, '').slice(0, 32),
    tiktokPixelId: String(data.tiktokPixelId ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    channels: legacyChannels,
    channelItems,
    translations,
    geminiUsage: sanitizeGeminiUsage(data.geminiUsage),
  };
}

export function buildChannelDeepLink(
  item: ChannelItem,
  companyWebsiteFallback?: string,
): { deepLink: string | null; webFallback: string } {
  const rawUrl = item.url.trim();
  const explicitFallback = item.fallbackUrl.trim();
  const defaultWeb = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : explicitFallback || companyWebsiteFallback || '';
  const webFallback = explicitFallback || defaultWeb || companyWebsiteFallback || rawUrl;

  if (item.iconType === 'line' || /line\.me|lin\.ee/i.test(rawUrl)) {
    const tiMatch = rawUrl.match(/line\.me\/(?:R\/)?ti\/p\/([@~]?[a-zA-Z0-9._-]+)/i);
    if (tiMatch?.[1]) {
      return {
        deepLink: `line://ti/p/${tiMatch[1]}`,
        webFallback,
      };
    }
    const linEeMatch = rawUrl.match(/^https?:\/\/lin\.ee\/([a-zA-Z0-9_-]+)/i);
    if (linEeMatch?.[1]) {
      return {
        deepLink: `line://nv/chat`,
        webFallback,
      };
    }
    return { deepLink: null, webFallback };
  }

  if (item.iconType === 'whatsapp' || /wa\.me|whatsapp\.com/i.test(rawUrl)) {
    const waMatch = rawUrl.match(/wa\.me\/(\d+)/i);
    if (waMatch?.[1]) {
      return {
        deepLink: `whatsapp://send?phone=${waMatch[1]}`,
        webFallback,
      };
    }
  }

  if (item.iconType === 'telegram' || /t\.me\//i.test(rawUrl)) {
    const tgMatch = rawUrl.match(/t\.me\/([a-zA-Z0-9_]+)/i);
    if (tgMatch?.[1]) {
      return {
        deepLink: `tg://resolve?domain=${tgMatch[1]}`,
        webFallback,
      };
    }
  }

  return { deepLink: null, webFallback };
}

export async function getPublicSiteSettings(): Promise<SiteSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'site'));
    if (!snap.exists()) {
      return DEFAULT_SITE_SETTINGS;
    }
    return mapSiteDoc(snap.data() as Record<string, unknown>);
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function saveSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
  const brandTitle = settings.brandTitle.trim().slice(0, 80) || 'مِرسال';
  const brandDescription = settings.brandDescription.trim().slice(0, 300);
  const logoUrl = normalizeLogoUrl(settings.logoUrl);
  const metaPixelId = settings.metaPixelId.replace(/[^0-9]/g, '').slice(0, 32);
  const tiktokPixelId = settings.tiktokPixelId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  const channelItems = sanitizeChannelItems(settings.channelItems);
  const channels = deriveLegacyChannelsMap(channelItems);

  const translations: SiteTranslations = {
    ar: sanitizeTranslationBranch(settings.translations?.ar, DEFAULT_TRANSLATIONS.ar),
    en: sanitizeTranslationBranch(settings.translations?.en, DEFAULT_TRANSLATIONS.en),
    th: sanitizeTranslationBranch(settings.translations?.th, DEFAULT_TRANSLATIONS.th),
  };

  const geminiUsage = sanitizeGeminiUsage(settings.geminiUsage);

  try {
    await setDoc(doc(db, 'settings', 'site'), {
      brandTitle,
      brandDescription,
      logoUrl,
      metaPixelId,
      tiktokPixelId,
      channels,
      channelItems,
      translations,
      geminiUsage,
      updatedAt: serverTimestamp(),
    });

    return {
      brandTitle,
      brandDescription,
      logoUrl,
      metaPixelId,
      tiktokPixelId,
      channels,
      channelItems,
      translations,
      geminiUsage,
      updatedAt: Date.now(),
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.WRITE, SITE_DOC_PATH);
  }
}

export async function hashAccessCode(code: string): Promise<string> {
  const trimmed = code.trim();
  if (!trimmed) return '';
  const data = new TextEncoder().encode(trimmed);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getOrBootstrapAccessControl(
  user: User,
): Promise<{ authorized: boolean; access: AccessControl | null }> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email) {
    return { authorized: false, access: null };
  }

  try {
    const ref = doc(db, 'settings', 'access');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initial: AccessControl = {
        ownerUid: user.uid,
        allowedEmails: [email],
        operatorName: (user.displayName || email.split('@')[0] || 'المشرف').slice(0, 60),
        operatorCodeHash: '',
        requireSecondStep: false,
      };
      await setDoc(ref, {
        ...initial,
        updatedAt: serverTimestamp(),
      });
      return { authorized: true, access: { ...initial, updatedAt: Date.now() } };
    }

    const data = snap.data() as Record<string, unknown>;
    const allowedEmails = Array.isArray(data.allowedEmails)
      ? data.allowedEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
      : [];

    if (!allowedEmails.includes(email)) {
      return { authorized: false, access: null };
    }

    return {
      authorized: true,
      access: {
        ownerUid: String(data.ownerUid || user.uid),
        allowedEmails,
        operatorName: String(data.operatorName || user.displayName || 'المشرف').slice(0, 60),
        operatorCodeHash: String(data.operatorCodeHash || ''),
        requireSecondStep: Boolean(data.requireSecondStep),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      return { authorized: false, access: null };
    }
    throw handleFirestoreError(err, OperationType.GET, ACCESS_DOC_PATH);
  }
}

export async function saveAccessControl(
  currentEmail: string,
  access: AccessControl,
): Promise<AccessControl> {
  const selfEmail = currentEmail.trim().toLowerCase();
  const normalizedList = Array.from(
    new Set(
      [selfEmail, ...access.allowedEmails.map((e) => e.trim().toLowerCase())].filter(
        (e) => e.includes('@') && e.length >= 3 && e.length <= 160,
      ),
    ),
  ).slice(0, 20);

  const operatorName = access.operatorName.trim().slice(0, 60) || 'المشرف';
  const operatorCodeHash = access.operatorCodeHash.replace(/[^a-f0-9]/g, '').slice(0, 128);
  const requireSecondStep = Boolean(access.requireSecondStep && operatorCodeHash.length > 0);

  try {
    await setDoc(doc(db, 'settings', 'access'), {
      ownerUid: access.ownerUid,
      allowedEmails: normalizedList,
      operatorName,
      operatorCodeHash,
      requireSecondStep,
      updatedAt: serverTimestamp(),
    });

    return {
      ownerUid: access.ownerUid,
      allowedEmails: normalizedList,
      operatorName,
      operatorCodeHash,
      requireSecondStep,
      updatedAt: Date.now(),
    };
  } catch (error) {
    throw handleFirestoreError(error, OperationType.WRITE, ACCESS_DOC_PATH);
  }
}
