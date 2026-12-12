import { LINK_CONSTRAINTS, MediaAttachment, MediaType, SourceType } from '../types/mediaLink';

export interface ParsedMediaResult {
  isValid: boolean;
  errorMessage: string | null;
  sourceType: SourceType;
  mediaType: MediaType;
  gdriveFileId: string;
  youtubeVideoId: string;
  resolvedMediaUrl: string;
  thumbnailUrl: string;
  proxyThumbPath: string;
  canInlinePlayInTelegram: boolean;
  targetUrl: string;
}

export function extractGoogleDriveFileId(rawInput: string): string | null {
  const input = rawInput.trim();
  if (!input) return null;

  const filePathMatch = input.match(/drive\.google\.com\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,128})/i);
  if (filePathMatch?.[1]) return filePathMatch[1];

  const queryIdMatch = input.match(/(?:drive|docs)\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]{10,128})/i);
  if (queryIdMatch?.[1]) return queryIdMatch[1];

  const lh3Match = input.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,128})/i);
  if (lh3Match?.[1]) return lh3Match[1];

  return null;
}

export function extractYouTubeVideoId(rawInput: string): string | null {
  const input = rawInput.trim();
  if (!input) return null;

  // youtu.be/VIDEO_ID
  const shortMatch = input.match(/youtu\.be\/([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/i);
  if (shortMatch?.[1]) return shortMatch[1];

  // youtube.com/watch?v=VIDEO_ID
  const watchMatch = input.match(/(?:youtube\.com|music\.youtube\.com)\/watch\?(?:.*&)?v=([a-zA-Z0-9_-]{11})(?:[&#]|$)/i);
  if (watchMatch?.[1]) return watchMatch[1];

  // youtube.com/shorts/VIDEO_ID, /embed/VIDEO_ID, /live/VIDEO_ID
  const pathMatch = input.match(/youtube\.com\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/i);
  if (pathMatch?.[1]) return pathMatch[1];

  return null;
}

export function inferMediaTypeFromUrl(url: string, fallback: MediaType = 'video'): MediaType {
  if (extractYouTubeVideoId(url)) return 'video';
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
      youtubeVideoId: '',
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
      youtubeVideoId: '',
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
      youtubeVideoId: '',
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
      youtubeVideoId: '',
      resolvedMediaUrl: '',
      thumbnailUrl: '',
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: trimmedTarget,
    };
  }

  // Parse custom thumbnail if it's a Google Drive or YouTube link
  let resolvedThumb = trimmedThumb;
  if (trimmedThumb) {
    const thumbDriveId = extractGoogleDriveFileId(trimmedThumb);
    const thumbYtId = extractYouTubeVideoId(trimmedThumb);
    if (thumbDriveId) {
      resolvedThumb = `/api/media/thumb/${thumbDriveId}.jpg`;
    } else if (thumbYtId) {
      resolvedThumb = `https://i.ytimg.com/vi/${thumbYtId}/hqdefault.jpg`;
    }
  }

  // YouTube link support (when not creating a cover-image-only external link card)
  const youtubeId = selectedMediaType !== 'link' ? extractYouTubeVideoId(trimmedUrl) : null;
  if (youtubeId) {
    const resolvedMediaUrl = `https://www.youtube.com/embed/${youtubeId}?rel=0`;
    const thumbnailUrl = resolvedThumb || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
    return {
      isValid: true,
      errorMessage: null,
      sourceType: 'youtube',
      mediaType: 'video',
      gdriveFileId: '',
      youtubeVideoId: youtubeId,
      resolvedMediaUrl,
      thumbnailUrl,
      proxyThumbPath: '',
      canInlinePlayInTelegram: false,
      targetUrl: '',
    };
  }

  // Google Drive link support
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
      youtubeVideoId: '',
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
    youtubeVideoId: '',
    resolvedMediaUrl: trimmedUrl,
    thumbnailUrl,
    proxyThumbPath: '',
    canInlinePlayInTelegram: selectedMediaType === 'video' && isDirectMp4,
    targetUrl: selectedMediaType === 'link' ? trimmedTarget : '',
  };
}

export function resolveAttachmentMedia(att: MediaAttachment): {
  kind: 'youtube' | 'gdrive-video' | 'gdrive-image' | 'gdrive-audio' | 'direct';
  src: string;
  driveId: string;
} {
  const url = att.url.trim();
  const ytId = extractYouTubeVideoId(url);
  if (att.type === 'video' && ytId) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${ytId}?rel=0`,
      driveId: '',
    };
  }

  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    if (att.type === 'video') {
      return {
        kind: 'gdrive-video',
        src: `https://drive.google.com/file/d/${driveId}/preview`,
        driveId,
      };
    }
    if (att.type === 'audio') {
      return {
        kind: 'gdrive-audio',
        src: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`,
        driveId,
      };
    }
    const isGif = /\.gif(\?|$)/i.test(url);
    return {
      kind: 'gdrive-image',
      src: `https://lh3.googleusercontent.com/d/${driveId}=${isGif ? 's0' : 'w1600'}`,
      driveId,
    };
  }

  return {
    kind: 'direct',
    src: url,
    driveId: '',
  };
}

export function buildLineExternalUrl(shareUrl: string): string {
  if (!shareUrl) return '';
  if (shareUrl.includes('openExternalBrowser=1')) return shareUrl;
  return shareUrl.includes('?')
    ? `${shareUrl}&openExternalBrowser=1`
    : `${shareUrl}?openExternalBrowser=1`;
}
