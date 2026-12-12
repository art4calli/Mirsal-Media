export type MediaType = 'video' | 'image' | 'gif' | 'link';
export type SourceType = 'gdrive' | 'direct';
export type RedirectMode = 'instant' | 'page';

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
} as const;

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
}
