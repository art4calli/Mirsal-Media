import { LINK_CONSTRAINTS, MediaType, SourceType } from '../types/mediaLink';

export interface ParsedMediaResult {
  isValid: boolean;
  errorMessage: string | null;
  sourceType: SourceType;
  mediaType: MediaType;
  gdriveFileId: string;
  resolvedMediaUrl: string;
  thumbnailUrl: string;
  proxyThumbPath: string;
  canInlinePlayInTelegram: boolean;
  targetUrl: string;
}

export function extractGoogleDriveFileId(rawInput: string): string | null {
  const input = rawInput.trim();
  if (!input) return null;

  // Match /file/d/FILE_ID/... or /d/FILE_ID/...
  const filePathMatch = input.match(/drive\.google\.com\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,128})/i);
  if (filePathMatch?.[1]) return filePathMatch[1];

  // Match ?id=FILE_ID or &id=FILE_ID on drive.google.com or docs.google.com
  const queryIdMatch = input.match(/(?:drive|docs)\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]{10,128})/i);
  if (queryIdMatch?.[1]) return queryIdMatch[1];

  // Match lh3.googleusercontent.com/d/FILE_ID
  const lh3Match = input.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,128})/i);
  if (lh3Match?.[1]) return lh3Match[1];

  return null;
}

export function inferMediaTypeFromUrl(url: string, fallback: MediaType = 'video'): MediaType {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.gif')) return 'gif';
  if (
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg') ||
    clean.endsWith('.png') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.avif')
  ) {
    return 'image';
  }
  if (
    clean.endsWith('.mp4') ||
    clean.endsWith('.webm') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.m4v')
  ) {
    return 'video';
  }
  return fallback;
}

export function isHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length < LINK_CONSTRAINTS.URL_MIN || trimmed.length > LINK_CONSTRAINTS.URL_MAX) {
    return false;
  }
  return /^https?:\/\/.+/i.test(trimmed);
}

export function isLocalOrHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > LINK_CONSTRAINTS.URL_MAX) return false;
  return /^https?:\/\/.+/i.test(trimmed) || /^\/[a-zA-Z0-9_./-]+$/.test(trimmed);
}

export function parseMediaInput(
  rawUrl: string,
  selectedMediaType: MediaType,
  customThumbInput: string = '',
  targetUrlInput: string = '',
): ParsedMediaResult {
  const trimmedUrl = rawUrl.trim();
  const trimmedThumb = customThumbInput.trim();
  const trimmedTarget = targetUrlInput.trim();

  if (!trimmedUrl) {
    return {
      isValid: false,
      errorMessage:
        selectedMediaType === 'link'
          ? 'يرجى إدخال رابط صورة البطاقة أولاً.'
          : 'يرجى إدخال رابط الفيديو أو الصورة أولاً.',
      sourceType: 'direct',
      mediaType: selectedMediaType,
      gdriveFileId: '',
      resolvedMediaUrl: '',
      thumbnailUrl: '',
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: trimmedTarget,
    };
  }

  if (!isHttpUrl(trimmedUrl)) {
    return {
      isValid: false,
      errorMessage: 'الرابط غير صالح. يجب أن يبدأ بـ https:// أو http://',
      sourceType: 'direct',
      mediaType: selectedMediaType,
      gdriveFileId: '',
      resolvedMediaUrl: '',
      thumbnailUrl: '',
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: trimmedTarget,
    };
  }

  if (selectedMediaType === 'link' && !isHttpUrl(trimmedTarget)) {
    return {
      isValid: false,
      errorMessage: 'يرجى إدخال الرابط الخارجي المستهدف (يجب أن يبدأ بـ https:// أو http://).',
      sourceType: 'direct',
      mediaType: selectedMediaType,
      gdriveFileId: '',
      resolvedMediaUrl: '',
      thumbnailUrl: '',
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: trimmedTarget,
    };
  }

  if (trimmedThumb && !isLocalOrHttpUrl(trimmedThumb)) {
    return {
      isValid: false,
      errorMessage: 'رابط صورة الغلاف المخصصة يجب أن يبدأ بـ https:// أو http://',
      sourceType: 'direct',
      mediaType: selectedMediaType,
      gdriveFileId: '',
      resolvedMediaUrl: '',
      thumbnailUrl: '',
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: trimmedTarget,
    };
  }

  // Parse custom thumbnail if it's a Google Drive link too
  let resolvedThumb = trimmedThumb;
  if (trimmedThumb) {
    const thumbDriveId = extractGoogleDriveFileId(trimmedThumb);
    if (thumbDriveId) {
      resolvedThumb = `/api/media/thumb/${thumbDriveId}.jpg`;
    }
  }

  const gdriveId = extractGoogleDriveFileId(trimmedUrl);

  if (gdriveId) {
    const resolvedMediaUrl =
      selectedMediaType === 'video'
        ? `https://drive.google.com/file/d/${gdriveId}/preview`
        : selectedMediaType === 'gif'
          ? `https://lh3.googleusercontent.com/d/${gdriveId}=s0`
          : `https://lh3.googleusercontent.com/d/${gdriveId}=w1600`;

    const proxyThumbPath = `/api/media/thumb/${gdriveId}.jpg`;
    const thumbnailUrl = resolvedThumb || proxyThumbPath;

    return {
      isValid: true,
      errorMessage: null,
      sourceType: 'gdrive',
      mediaType: selectedMediaType,
      gdriveFileId: gdriveId,
      resolvedMediaUrl,
      thumbnailUrl,
      proxyThumbPath,
      canInlinePlayInTelegram: false,
      targetUrl: selectedMediaType === 'link' ? trimmedTarget : '',
    };
  }

  // Direct URL
  const isDirectMp4 = /\.mp4(\?|$)/i.test(trimmedUrl);
  const thumbnailUrl =
    resolvedThumb ||
    (selectedMediaType === 'image' || selectedMediaType === 'gif' || selectedMediaType === 'link'
      ? trimmedUrl
      : '');

  return {
    isValid: true,
    errorMessage: null,
    sourceType: 'direct',
    mediaType: selectedMediaType,
    gdriveFileId: '',
    resolvedMediaUrl: trimmedUrl,
    thumbnailUrl,
    proxyThumbPath: '',
    canInlinePlayInTelegram: selectedMediaType === 'video' && isDirectMp4,
    targetUrl: selectedMediaType === 'link' ? trimmedTarget : '',
  };
}

export function buildLineExternalUrl(shareUrl: string): string {
  if (!shareUrl) return '';
  if (shareUrl.includes('openExternalBrowser=1')) return shareUrl;
  return shareUrl.includes('?')
    ? `${shareUrl}&openExternalBrowser=1`
    : `${shareUrl}?openExternalBrowser=1`;
}

