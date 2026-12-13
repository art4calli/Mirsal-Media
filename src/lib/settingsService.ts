import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError } from '../firebase';
import { OperationType } from './firestoreErrors';
import { DEFAULT_TRANSLATIONS } from './i18n';
import { extractGoogleDriveFileId } from './mediaParser';
import {
  AccessControl,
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

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandTitle: 'مِرسال',
  brandDescription: '',
  logoUrl: '',
  metaPixelId: '',
  tiktokPixelId: '',
  channels: { ...EMPTY_CHANNELS },
  translations: {
    ar: { ...DEFAULT_TRANSLATIONS.ar },
    en: { ...DEFAULT_TRANSLATIONS.en },
    th: { ...DEFAULT_TRANSLATIONS.th },
  },
};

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

export function normalizeChannelValue(key: keyof SocialChannels, raw: string): string {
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

function mapSiteDoc(data: Record<string, unknown>): SiteSettings {
  const rawChannels = (data.channels as Record<string, unknown>) || {};
  const channels: SocialChannels = {
    whatsapp: String(rawChannels.whatsapp ?? ''),
    line: String(rawChannels.line ?? ''),
    telegram: String(rawChannels.telegram ?? ''),
    instagram: String(rawChannels.instagram ?? ''),
    tiktok: String(rawChannels.tiktok ?? ''),
    facebook: String(rawChannels.facebook ?? ''),
    phone: String(rawChannels.phone ?? ''),
    website: String(rawChannels.website ?? ''),
  };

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
    channels,
    translations,
  };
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

  const channels: SocialChannels = {
    whatsapp: normalizeChannelValue('whatsapp', settings.channels.whatsapp),
    line: normalizeChannelValue('line', settings.channels.line),
    telegram: normalizeChannelValue('telegram', settings.channels.telegram),
    instagram: normalizeChannelValue('instagram', settings.channels.instagram),
    tiktok: normalizeChannelValue('tiktok', settings.channels.tiktok),
    facebook: normalizeChannelValue('facebook', settings.channels.facebook),
    phone: normalizeChannelValue('phone', settings.channels.phone),
    website: normalizeChannelValue('website', settings.channels.website),
  };

  const translations: SiteTranslations = {
    ar: sanitizeTranslationBranch(settings.translations?.ar, DEFAULT_TRANSLATIONS.ar),
    en: sanitizeTranslationBranch(settings.translations?.en, DEFAULT_TRANSLATIONS.en),
    th: sanitizeTranslationBranch(settings.translations?.th, DEFAULT_TRANSLATIONS.th),
  };

  try {
    await setDoc(doc(db, 'settings', 'site'), {
      brandTitle,
      brandDescription,
      logoUrl,
      metaPixelId,
      tiktokPixelId,
      channels,
      translations,
      updatedAt: serverTimestamp(),
    });

    return {
      brandTitle,
      brandDescription,
      logoUrl,
      metaPixelId,
      tiktokPixelId,
      channels,
      translations,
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
