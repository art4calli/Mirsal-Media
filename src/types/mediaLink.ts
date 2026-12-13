export type MediaType = 'video' | 'image' | 'gif' | 'link';
export type SourceType = 'gdrive' | 'youtube' | 'direct';
export type RedirectMode = 'instant' | 'page';
export type AttachmentType = 'image' | 'video' | 'audio' | 'page' | 'pdf' | 'text';
export type CtaType = 'none' | 'page' | 'pdf';
export type TrafficSource = 'line' | 'whatsapp' | 'telegram' | 'facebook' | 'x' | 'direct';
export type SupportedLocale = 'ar' | 'en' | 'th';

export type ChannelIconType =
  | 'whatsapp'
  | 'line'
  | 'telegram'
  | 'youtube'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'x'
  | 'phone'
  | 'website'
  | 'custom';

export const LINK_CONSTRAINTS = {
  ID_MIN: 4,
  ID_MAX: 64,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  TITLE_MIN: 1,
  TITLE_MAX: 140,
  DESCRIPTION_MAX: 500,
  URL_MIN: 8,
  URL_MAX: 2048,
  GDRIVE_ID_MAX: 128,
  MAX_ATTACHMENTS: 10,
  ATTACHMENT_LABEL_MAX: 100,
  ATTACHMENT_TEXT_MAX: 1000,
} as const;

export interface MediaAttachment {
  type: AttachmentType;
  url: string;
  label: string;
  text?: string;
}

export interface LinkLocaleText {
  title: string;
  description: string;
}

export interface LinkTranslations {
  en: LinkLocaleText;
  th: LinkLocaleText;
}

export const EMPTY_LINK_TRANSLATIONS: LinkTranslations = {
  en: { title: '', description: '' },
  th: { title: '', description: '' },
};

export type SourceStats = Record<TrafficSource, number>;

export const EMPTY_SOURCE_STATS: SourceStats = {
  line: 0,
  whatsapp: 0,
  telegram: 0,
  facebook: 0,
  x: 0,
  direct: 0,
};

export interface MediaLink {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  mediaType: MediaType;
  sourceType: SourceType;
  originalUrl: string;
  gdriveFileId: string;
  resolvedMediaUrl: string;
  thumbnailUrl: string;
  targetUrl: string;
  redirectMode: RedirectMode;
  attachments: MediaAttachment[];
  isHidden: boolean;
  expiresAt: number;
  ctaUrl: string;
  ctaType: CtaType;
  translations: LinkTranslations;
  viewsCount: number;
  clicksCount: number;
  sourceStats: SourceStats;
  createdAt?: number;
  updatedAt?: number;
}

export interface MediaLinkDraft {
  title: string;
  description: string;
  mediaType: MediaType;
  originalUrl: string;
  customThumbnailUrl: string;
  targetUrl: string;
  redirectMode: RedirectMode;
  attachments: MediaAttachment[];
  isHidden?: boolean;
  expiresAt: number;
  ctaUrl: string;
  ctaType: CtaType;
  translations?: LinkTranslations;
}

export interface SocialChannels {
  whatsapp: string;
  line: string;
  telegram: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  phone: string;
  website: string;
}

export interface ChannelItem {
  id: string;
  name: string;
  iconType: ChannelIconType;
  iconUrl: string;
  url: string;
  fallbackUrl: string;
}

export type TranslationMap = Record<string, string>;

export interface SiteTranslations {
  ar: TranslationMap;
  en: TranslationMap;
  th: TranslationMap;
}

export interface GeminiUsageStats {
  dayKey: string;
  dailyRequests: number;
  dailyTokens: number;
  totalRequests: number;
  totalTokens: number;
  lastUsedAt: number;
}

export const EMPTY_GEMINI_USAGE: GeminiUsageStats = {
  dayKey: '',
  dailyRequests: 0,
  dailyTokens: 0,
  totalRequests: 0,
  totalTokens: 0,
  lastUsedAt: 0,
};

export interface SiteSettings {
  brandTitle: string;
  brandDescription: string;
  logoUrl: string;
  metaPixelId: string;
  tiktokPixelId: string;
  channels: SocialChannels;
  channelItems: ChannelItem[];
  translations: SiteTranslations;
  geminiUsage?: GeminiUsageStats;
  updatedAt?: number;
}

export interface AccessControl {
  ownerUid: string;
  allowedEmails: string[];
  operatorName: string;
  operatorCodeHash: string;
  requireSecondStep: boolean;
  updatedAt?: number;
}
