export type MediaType = 'video' | 'image' | 'gif' | 'link';
export type SourceType = 'gdrive' | 'youtube' | 'direct';
export type RedirectMode = 'instant' | 'page';
export type AttachmentType = 'image' | 'video' | 'audio';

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
} as const;

export interface MediaAttachment {
  type: AttachmentType;
  url: string;
  label: string;
}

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
}
