import React, { useEffect, useMemo, useState } from 'react';
import {
  AlignRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Maximize2,
  Music,
  Play,
  Share2,
  X,
} from 'lucide-react';
import { getLocaleMeta, tLinkField, tText } from '../lib/i18n';
import {
  detectTrafficSource,
  getPublicMediaLink,
  recordLinkClick,
  recordLinkView,
} from '../lib/linksService';
import {
  buildLineExternalUrl,
  extractYouTubeVideoId,
  resolveAttachmentMedia,
} from '../lib/mediaParser';
import { initPixels, trackPixelCustomEvent } from '../lib/pixels';
import { buildChannelDeepLink, DEFAULT_SITE_SETTINGS } from '../lib/settingsService';
import {
  ChannelItem,
  MediaLink,
  SiteSettings,
  SupportedLocale,
} from '../types/mediaLink';
import { ChannelBrandIcon } from './BrandIcons';

interface WatchPageProps {
  linkId: string;
  previewLink?: MediaLink | null;
  siteSettings?: SiteSettings;
  locale: SupportedLocale;
  onChangeLocale: (locale: SupportedLocale) => void;
}

interface GalleryImageItem {
  src: string;
  label: string;
}

interface GalleryVideoItem {
  kind: 'youtube' | 'gdrive' | 'direct';
  src: string;
  gdriveFileId: string;
  thumb: string;
  label: string;
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export const WatchPage: React.FC<WatchPageProps> = ({
  linkId,
  previewLink = null,
  siteSettings = DEFAULT_SITE_SETTINGS,
  locale,
  onChangeLocale,
}) => {
  const [item, setItem] = useState<MediaLink | null>(previewLink);
  const [loading, setLoading] = useState(!previewLink);
  const [notFound, setNotFound] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [drivePlayerMode, setDrivePlayerMode] = useState<'embed' | 'direct'>('embed');

  // Share menu
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Countdown tick
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Slideshows & Lightbox
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageSlidePaused, setImageSlidePaused] = useState(false);
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [videoSlidePaused, setVideoSlidePaused] = useState(false);
  const [lightbox, setLightbox] = useState<
    { kind: 'image' | 'video'; index: number } | null
  >(null);

  const tr = (key: string) => tText(siteSettings.translations, locale, key);
  const { dir } = getLocaleMeta(locale);

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
  }, [dir, locale]);

  useEffect(() => {
    if (!item || previewLink) return;
    const localizedTitle = item.isHidden
      ? siteSettings.brandTitle
      : tLinkField(item, locale, 'title');
    document.title = `${localizedTitle} — ${siteSettings.brandTitle}`;
  }, [item, locale, previewLink, siteSettings.brandTitle]);

  useEffect(() => {
    if (previewLink) {
      setItem(previewLink);
      setLoading(false);
      setNotFound(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    getPublicMediaLink(linkId)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        setItem(res);
        const localizedTitle = res.isHidden
          ? siteSettings.brandTitle
          : tLinkField(res, locale, 'title');
        document.title = `${localizedTitle} — ${siteSettings.brandTitle}`;

        // Pixels & Analytics (skip if hidden)
        if (!res.isHidden) {
          const source = detectTrafficSource();
          void recordLinkView(res.id, source);
          initPixels(siteSettings.metaPixelId, siteSettings.tiktokPixelId);
          trackPixelCustomEvent(
            'ViewContent',
            siteSettings.metaPixelId,
            siteSettings.tiktokPixelId,
            {
              content_name: res.title,
              content_category: res.mediaType,
              traffic_source: source,
            },
          );
        }

        const isExpired = res.expiresAt > 0 && Date.now() > res.expiresAt;
        if (
          !res.isHidden &&
          !isExpired &&
          res.mediaType === 'link' &&
          res.redirectMode === 'instant' &&
          /^https?:\/\//i.test(res.targetUrl)
        ) {
          void recordLinkClick(res.id);
          window.location.replace(res.targetUrl);
          return;
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    linkId,
    previewLink,
    siteSettings.brandTitle,
    siteSettings.metaPixelId,
    siteSettings.tiktokPixelId,
  ]);

  // Live countdown interval when expiresAt is set
  useEffect(() => {
    if (!item?.expiresAt || item.expiresAt <= 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [item?.expiresAt]);

  // Build unified image, video, audio, text, and action link collections
  const { allImages, allVideos, allAudios, allTextBlocks, allActionLinks } = useMemo(() => {
    if (!item) {
      return {
        allImages: [] as GalleryImageItem[],
        allVideos: [] as GalleryVideoItem[],
        allAudios: [] as Array<{ src: string; driveId: string; kind: string; label: string }>,
        allTextBlocks: [] as Array<{ title: string; text: string }>,
        allActionLinks: [] as Array<{ type: 'page' | 'pdf'; url: string; label: string }>,
      };
    }

    const imgs: GalleryImageItem[] = [];
    const vids: GalleryVideoItem[] = [];
    const auds: Array<{ src: string; driveId: string; kind: string; label: string }> = [];
    const txtBlocks: Array<{ title: string; text: string }> = [];
    const actionLinks: Array<{ type: 'page' | 'pdf'; url: string; label: string }> = [];

    if (item.mediaType === 'video') {
      vids.push({
        kind: item.sourceType,
        src: item.resolvedMediaUrl,
        gdriveFileId: item.gdriveFileId,
        thumb: item.thumbnailUrl,
        label: item.title,
      });
    } else {
      imgs.push({
        src: item.resolvedMediaUrl,
        label: item.title,
      });
    }

    for (const att of item.attachments || []) {
      if (att.type === 'text') {
        const cleanTitle = (att.label || '').trim();
        const cleanText = (att.text || '').trim();
        if (cleanTitle || cleanText) {
          txtBlocks.push({ title: cleanTitle, text: cleanText });
        }
        continue;
      }

      if (att.type === 'page' || att.type === 'pdf') {
        const cleanUrl = (att.url || '').trim();
        if (/^https?:\/\//i.test(cleanUrl)) {
          actionLinks.push({
            type: att.type,
            url: cleanUrl,
            label: (att.label || '').trim(),
          });
        }
        continue;
      }

      const resolved = resolveAttachmentMedia(att);
      if (att.type === 'image') {
        imgs.push({ src: resolved.src, label: att.label || item.title });
      } else if (att.type === 'video') {
        const ytId = extractYouTubeVideoId(att.url);
        const autoThumb = ytId
          ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
          : resolved.driveId
            ? `/api/media/thumb/${resolved.driveId}.jpg`
            : '';
        vids.push({
          kind:
            resolved.kind === 'youtube'
              ? 'youtube'
              : resolved.kind === 'gdrive-video'
                ? 'gdrive'
                : 'direct',
          src: resolved.src,
          gdriveFileId: resolved.driveId,
          thumb: autoThumb,
          label: att.label || item.title,
        });
      } else if (att.type === 'audio') {
        auds.push({
          src: resolved.src,
          driveId: resolved.driveId,
          kind: resolved.kind,
          label: att.label,
        });
      }
    }

    return {
      allImages: imgs,
      allVideos: vids,
      allAudios: auds,
      allTextBlocks: txtBlocks,
      allActionLinks: actionLinks,
    };
  }, [item]);

  const useImageSlideshow = allImages.length >= 3;
  const useVideoSlideshow = allVideos.length >= 3;

  // Auto-advance image slideshow when 3+ images
  useEffect(() => {
    if (!useImageSlideshow || imageSlidePaused || lightbox) return;
    const id = window.setInterval(() => {
      setActiveImageIdx((prev) => (prev + 1) % allImages.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [useImageSlideshow, imageSlidePaused, lightbox, allImages.length]);

  // Auto-advance video slideshow thumbnails when 3+ videos
  useEffect(() => {
    if (!useVideoSlideshow || videoSlidePaused || lightbox) return;
    const id = window.setInterval(() => {
      setActiveVideoIdx((prev) => (prev + 1) % allVideos.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [useVideoSlideshow, videoSlidePaused, lightbox, allVideos.length]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const cleanWatchUrl = item ? `${origin}/v/${item.id}` : '';
  const withVia = (via: string) => `${cleanWatchUrl}?via=${via}`;
  const lineWatchUrl = buildLineExternalUrl(withVia('line'));

  const handleCopy = async () => {
    if (!cleanWatchUrl) return;
    try {
      await navigator.clipboard.writeText(cleanWatchUrl);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setShareOpen(false);
      }, 1400);
    } catch {
      // Ignore
    }
  };

  const handleTrackOutboundClick = () => {
    if (!item || previewLink) return;
    void recordLinkClick(item.id);
    trackPixelCustomEvent(
      'Contact',
      siteSettings.metaPixelId,
      siteSettings.tiktokPixelId,
      { content_name: item.title },
    );
  };

  const renderBrandHeader = () => (
    <header className="border-b border-slate-800/80 bg-slate-950/95 sticky top-0 z-30">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {siteSettings.logoUrl && (
            <img
              src={siteSettings.logoUrl}
              alt={siteSettings.brandTitle}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-slate-800 shrink-0"
            />
          )}
          <span className="text-lg font-bold tracking-tight text-white truncate">
            {siteSettings.brandTitle || 'مِرسال'}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg shrink-0">
          {(['ar', 'en', 'th'] as const).map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => onChangeLocale(loc)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                locale === loc
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {getLocaleMeta(loc).shortLabel}
            </button>
          ))}
        </div>
      </div>
    </header>
  );

  const activeChannels = useMemo(() => {
    return (siteSettings.channelItems || []).filter(
      (ch) => ch.url && (ch.url.startsWith('http://') || ch.url.startsWith('https://') || ch.url.startsWith('tel:')),
    );
  }, [siteSettings.channelItems]);

  const companyWebsiteFallback = useMemo(() => {
    const siteCh = (siteSettings.channelItems || []).find(
      (c) => c.iconType === 'website' && /^https?:\/\//i.test(c.url),
    );
    return siteCh?.url || siteSettings.channels?.website || '';
  }, [siteSettings.channelItems, siteSettings.channels]);

  const handleOpenChannel = (
    e: React.MouseEvent<HTMLAnchorElement>,
    ch: ChannelItem,
  ) => {
    handleTrackOutboundClick();

    if (ch.url.startsWith('tel:')) {
      return;
    }

    const { deepLink, webFallback } = buildChannelDeepLink(ch, companyWebsiteFallback);
    if (!deepLink) {
      // If user supplied a custom fallbackUrl on a non-app channel, let default href open
      return;
    }

    const isSafeDeep = /^(line|whatsapp|tg):\/\//i.test(deepLink);
    const isSafeFallback = /^https?:\/\//i.test(webFallback);
    if (!isSafeDeep) return;

    e.preventDefault();

    let appOpened = false;
    const markOpened = () => {
      appOpened = true;
      cleanup();
    };
    const onVisChange = () => {
      if (document.hidden) {
        markOpened();
      }
    };
    const cleanup = () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pagehide', markOpened);
      window.removeEventListener('blur', markOpened);
    };

    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pagehide', markOpened);
    window.addEventListener('blur', markOpened);

    window.location.href = deepLink;

    window.setTimeout(() => {
      cleanup();
      if (!appOpened && !document.hidden && isSafeFallback) {
        window.location.href = webFallback;
      }
    }, 1400);
  };

  const renderChannelFooter = () => {
    if (activeChannels.length === 0) return null;
    return (
      <footer className="border-t border-slate-800/80 bg-slate-950 py-5 mt-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-3">
          {activeChannels.map((ch) => (
            <a
              key={ch.id}
              href={ch.url}
              target={ch.url.startsWith('tel:') ? undefined : '_blank'}
              rel={ch.url.startsWith('tel:') ? undefined : 'noopener noreferrer'}
              onClick={(e) => handleOpenChannel(e, ch)}
              aria-label={ch.name || ch.iconType}
              title={ch.name || ch.iconType}
              className="w-11 h-11 rounded-full bg-slate-900 border border-slate-800 hover:border-teal-500 hover:bg-teal-600 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
            >
              <ChannelBrandIcon
                iconType={ch.iconType}
                iconUrl={ch.iconUrl}
                alt={ch.name || ch.iconType}
                className="w-5 h-5"
              />
            </a>
          ))}
        </div>
      </footer>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        {renderBrandHeader()}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-4xl w-full space-y-4">
            <div className="aspect-video w-full rounded-xl bg-slate-900 animate-pulse" />
            <div className="h-7 w-2/3 bg-slate-900 rounded animate-pulse" />
            <div className="h-4 w-1/2 bg-slate-900 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !item || (item.isHidden && !previewLink)) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        {renderBrandHeader()}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
            <EyeOff className="w-10 h-10 text-slate-400 mx-auto" />
            <h1 className="text-xl font-semibold">{tr('watchUnavailableTitle')}</h1>
            <p className="text-sm text-slate-400">{tr('watchUnavailableDesc')}</p>
          </div>
        </main>
        {renderChannelFooter()}
      </div>
    );
  }

  const displayTitle = tLinkField(item, locale, 'title');
  const displayDescription = tLinkField(item, locale, 'description');

  const isExpired = item.expiresAt > 0 && nowMs > item.expiresAt;
  const msRemaining = item.expiresAt > 0 ? Math.max(0, item.expiresAt - nowMs) : 0;

  if (
    item.mediaType === 'link' &&
    item.redirectMode === 'instant' &&
    !previewLink &&
    !isExpired &&
    /^https?:\/\//i.test(item.targetUrl)
  ) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        {renderBrandHeader()}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-4">
            <ExternalLink className="w-9 h-9 text-teal-400 mx-auto" />
            <h1 className="text-lg font-semibold leading-snug">{displayTitle}</h1>
            <p className="text-xs text-slate-400">{tr('watchInstantRedirecting')}</p>
            <a
              href={item.targetUrl}
              rel="noopener noreferrer"
              onClick={handleTrackOutboundClick}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors"
            >
              {item.ctaType === 'pdf' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              <span>
                {item.ctaType === 'pdf' ? tr('watchOpenPdfBtn') : tr('watchOpenPageBtn')}
              </span>
            </a>
          </div>
        </main>
        {renderChannelFooter()}
      </div>
    );
  }

  const encodedUrl = encodeURIComponent(withVia('whatsapp'));
  const encodedTelegramUrl = encodeURIComponent(withVia('telegram'));
  const encodedFbUrl = encodeURIComponent(withVia('facebook'));
  const encodedXUrl = encodeURIComponent(withVia('x'));
  const encodedLineUrl = encodeURIComponent(lineWatchUrl);
  const encodedTitle = encodeURIComponent(displayTitle);

  // Determine external action button (link card target OR optional ctaUrl)
  const actionUrl =
    item.mediaType === 'link' ? item.targetUrl : item.ctaUrl;
  const hasActionUrl = /^https?:\/\//i.test(actionUrl || '');
  const isActionPdf =
    item.ctaType === 'pdf' || /\.pdf(\?|$|#)/i.test(actionUrl || '');

  const renderVideoPlayer = (vid: GalleryVideoItem) => {
    if (vid.kind === 'youtube') {
      return (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={vid.src}
            title={vid.label || item.title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      );
    }

    if (vid.kind === 'gdrive') {
      return (
        <div>
          <div className="aspect-video w-full bg-black">
            {drivePlayerMode === 'embed' ? (
              <iframe
                src={vid.src}
                title={vid.label || item.title}
                className="w-full h-full border-0"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <video
                src={`https://drive.usercontent.google.com/download?id=${encodeURIComponent(
                  vid.gdriveFileId,
                )}&export=download&confirm=t`}
                poster={vid.thumb || undefined}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            )}
          </div>
          <div className="bg-slate-900 border-t border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                setDrivePlayerMode((m) => (m === 'embed' ? 'direct' : 'embed'))
              }
              className="px-3 py-1 font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded transition-colors cursor-pointer"
            >
              {drivePlayerMode === 'embed' ? 'تجربة المشغل المباشر' : 'مشغل Drive'}
            </button>
            <a
              href={`https://drive.google.com/file/d/${encodeURIComponent(
                vid.gdriveFileId,
              )}/view`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-400 hover:text-teal-300 underline"
            >
              Drive
            </a>
          </div>
        </div>
      );
    }

    return (
      <div className="aspect-video w-full bg-black">
        <video
          src={vid.src}
          poster={vid.thumb || undefined}
          controls
          playsInline
          className="w-full h-full object-contain"
        />
      </div>
    );
  };

  // Non-slideshow secondary attachments
  const extraNonSlideshowImages = useImageSlideshow
    ? []
    : item.mediaType === 'video'
      ? allImages
      : allImages.slice(1);
  const extraNonSlideshowVideos = useVideoSlideshow
    ? []
    : item.mediaType === 'video'
      ? allVideos.slice(1)
      : allVideos;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {renderBrandHeader()}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {previewLink && (
          <div className="bg-teal-950/60 border border-teal-800/70 rounded-lg px-4 py-2.5 text-xs text-teal-200 flex items-center justify-between gap-4">
            <span>معاينة محلية لصفحة الرابط قبل الحفظ النهائي</span>
          </div>
        )}

        {/* Offer Expiry Countdown or Ended Banner */}
        {item.expiresAt > 0 && (
          <div
            className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
              isExpired
                ? 'bg-rose-950/50 border-rose-800/70 text-rose-100'
                : 'bg-teal-950/50 border-teal-800/70 text-teal-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 shrink-0" />
              <div className="text-xs sm:text-sm font-medium">
                {isExpired ? tr('watchOfferEnded') : tr('watchOfferEndsIn')}
              </div>
            </div>
            {!isExpired && (
              <span
                dir="ltr"
                className="font-mono text-sm sm:text-base font-bold text-white tabular-nums"
              >
                {formatCountdown(msRemaining)}
              </span>
            )}
          </div>
        )}

        {isExpired ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-2">
            <h1 className="text-xl font-bold text-white">{tr('watchOfferEnded')}</h1>
            <p className="text-sm text-slate-400">{tr('watchOfferEndedDesc')}</p>
          </div>
        ) : (
          <>
            {/* Primary Media Stage */}
            <div className="rounded-xl overflow-hidden bg-black border border-slate-800">
              {item.mediaType === 'video' ? (
                useVideoSlideshow ? (
                  <div
                    onMouseEnter={() => setVideoSlidePaused(true)}
                    onMouseLeave={() => setVideoSlidePaused(false)}
                  >
                    {renderVideoPlayer(allVideos[activeVideoIdx] || allVideos[0])}
                    <div className="bg-slate-900 border-t border-slate-800 p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                        <span>{tr('watchVideoGalleryTitle')} ({allVideos.length})</span>
                        <span>{tr('watchClickToZoom')}</span>
                      </div>
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {allVideos.map((vid, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setActiveVideoIdx(idx);
                              setLightbox({ kind: 'video', index: idx });
                            }}
                            className={`relative w-28 h-16 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer group ${
                              activeVideoIdx === idx
                                ? 'border-teal-500 scale-[1.02]'
                                : 'border-slate-700 opacity-75 hover:opacity-100'
                            }`}
                          >
                            {vid.thumb ? (
                              <img
                                src={vid.thumb}
                                alt={vid.label}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-slate-800 flex items-center justify-center text-teal-400">
                                <Film className="w-5 h-5" />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                              <Play className="w-4 h-4 fill-white" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  renderVideoPlayer(allVideos[0])
                )
              ) : useImageSlideshow ? (
                <div
                  onMouseEnter={() => setImageSlidePaused(true)}
                  onMouseLeave={() => setImageSlidePaused(false)}
                >
                  <button
                    type="button"
                    onClick={() => setLightbox({ kind: 'image', index: activeImageIdx })}
                    className="relative w-full max-h-[70vh] bg-slate-950 flex items-center justify-center overflow-hidden cursor-zoom-in group"
                  >
                    <img
                      src={allImages[activeImageIdx]?.src}
                      alt={allImages[activeImageIdx]?.label || item.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[70vh] w-auto max-w-full object-contain"
                    />
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 bg-black/70 text-white text-[11px] rounded-md inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                      <Maximize2 className="w-3 h-3" />
                      <span>{tr('watchClickToZoom')}</span>
                    </span>
                  </button>

                  <div className="bg-slate-900 border-t border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                      <span>{tr('watchGalleryTitle')} ({allImages.length})</span>
                      <span className="tabular-nums">
                        {activeImageIdx + 1} / {allImages.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                      {allImages.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setActiveImageIdx(idx);
                            setLightbox({ kind: 'image', index: idx });
                          }}
                          className={`relative w-24 h-16 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                            activeImageIdx === idx
                              ? 'border-teal-500 scale-[1.02]'
                              : 'border-slate-700 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={img.src}
                            alt={img.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : !imgError ? (
                <button
                  type="button"
                  onClick={() => setLightbox({ kind: 'image', index: 0 })}
                  className="relative max-h-[75vh] w-full flex items-center justify-center bg-slate-950 cursor-zoom-in group"
                >
                  <img
                    src={item.resolvedMediaUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="max-h-[75vh] w-auto max-w-full object-contain"
                  />
                  <span className="absolute bottom-3 right-3 px-2.5 py-1 bg-black/70 text-white text-[11px] rounded-md inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3 h-3" />
                    <span>{tr('watchClickToZoom')}</span>
                  </span>
                </button>
              ) : (
                <div className="aspect-video w-full flex flex-col items-center justify-center gap-3 text-slate-400 p-6">
                  <ImageIcon className="w-10 h-10 text-teal-400" />
                </div>
              )}
            </div>

            {/* Topic Card with Icon-Only Share Popover */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <h1 className="text-2xl sm:text-3xl font-bold text-white leading-snug text-balance">
                  {displayTitle}
                </h1>

                {/* Icon-only Share Button */}
                {!previewLink && (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShareOpen((o) => !o)}
                      aria-label={tr('watchShareTitle')}
                      title={tr('watchShareTitle')}
                      className="w-11 h-11 rounded-full bg-slate-800 hover:bg-teal-600 text-slate-100 hover:text-white flex items-center justify-center border border-slate-700 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-5 h-5" />
                    </button>

                    {shareOpen && (
                      <div className="absolute left-0 mt-2 w-52 bg-slate-900 border border-slate-700 rounded-xl shadow-xl p-2 z-40 space-y-1">
                        <p className="px-2.5 py-1 text-[11px] text-slate-400">
                          {tr('watchShareTitle')}
                        </p>
                        {/* 1. LINE First */}
                        <a
                          href={`https://social-plugins.line.me/lineit/share?url=${encodedLineUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShareOpen(false)}
                          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-white bg-emerald-700/80 hover:bg-emerald-600 rounded-lg transition-colors"
                        >
                          <span>LINE</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShareOpen(false)}
                          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          <span>WhatsApp</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://t.me/share/url?url=${encodedTelegramUrl}&text=${encodedTitle}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShareOpen(false)}
                          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          <span>Telegram</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://www.facebook.com/sharer/sharer.php?u=${encodedFbUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShareOpen(false)}
                          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          <span>Facebook</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://twitter.com/intent/tweet?url=${encodedXUrl}&text=${encodedTitle}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShareOpen(false)}
                          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          <span>X (Twitter)</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-teal-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer border-t border-slate-800 mt-1 pt-2"
                        >
                          <span>{copied ? '✓' : tr('watchCopyLink')}</span>
                          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {displayDescription && (
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line border-t border-slate-800 pt-4">
                  {displayDescription}
                </p>
              )}

              {/* Attached Text Blocks (Title + Description) */}
              {allTextBlocks.length > 0 && (
                <div className="border-t border-slate-800 pt-4 space-y-3">
                  {allTextBlocks.map((blk, idx) => (
                    <div
                      key={`txt-${idx}`}
                      className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-1.5"
                    >
                      {blk.title && (
                        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                          <AlignRight className="w-4 h-4 text-teal-400 shrink-0" />
                          <span>{blk.title}</span>
                        </h3>
                      )}
                      {blk.text && (
                        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                          {blk.text}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* External Webpage or PDF Action Buttons (primary target/cta + attached page/pdf links) */}
              {(hasActionUrl || allActionLinks.length > 0) && (
                <div className="border-t border-slate-800 pt-4 flex flex-wrap items-center gap-3">
                  {hasActionUrl && (
                    <a
                      href={actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleTrackOutboundClick}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-xl transition-colors"
                    >
                      {isActionPdf ? (
                        <FileText className="w-4 h-4" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      <span>
                        {isActionPdf ? tr('watchOpenPdfBtn') : tr('watchOpenPageBtn')}
                      </span>
                    </a>
                  )}

                  {allActionLinks.map((act, idx) => {
                    const actIsPdf =
                      act.type === 'pdf' || /\.pdf(\?|$|#)/i.test(act.url);
                    return (
                      <a
                        key={`act-${idx}`}
                        href={act.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleTrackOutboundClick}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-xl transition-colors"
                      >
                        {actIsPdf ? (
                          <FileText className="w-4 h-4 shrink-0" />
                        ) : (
                          <ExternalLink className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {act.label ||
                            (actIsPdf ? tr('watchOpenPdfBtn') : tr('watchOpenPageBtn'))}
                        </span>
                      </a>
                    );
                  })}
                </div>
              )}

              {/* Secondary Image Gallery Slideshow when main item was Video and there are 3+ extra images */}
              {item.mediaType === 'video' && useImageSlideshow && (
                <div
                  className="border-t border-slate-800 pt-5 space-y-3"
                  onMouseEnter={() => setImageSlidePaused(true)}
                  onMouseLeave={() => setImageSlidePaused(false)}
                >
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="font-semibold">
                      {tr('watchGalleryTitle')} ({allImages.length})
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {activeImageIdx + 1} / {allImages.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLightbox({ kind: 'image', index: activeImageIdx })}
                    className="relative w-full aspect-video bg-black rounded-xl overflow-hidden flex items-center justify-center cursor-zoom-in border border-slate-800"
                  >
                    <img
                      src={allImages[activeImageIdx]?.src}
                      alt={allImages[activeImageIdx]?.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </button>

                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {allImages.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveImageIdx(idx);
                          setLightbox({ kind: 'image', index: idx });
                        }}
                        className={`w-24 h-16 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                          activeImageIdx === idx
                            ? 'border-teal-500'
                            : 'border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={img.src}
                          alt={img.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Secondary Video Gallery Slideshow when main item was Image/Link and there are 3+ extra videos */}
              {item.mediaType !== 'video' && useVideoSlideshow && (
                <div
                  className="border-t border-slate-800 pt-5 space-y-3"
                  onMouseEnter={() => setVideoSlidePaused(true)}
                  onMouseLeave={() => setVideoSlidePaused(false)}
                >
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="font-semibold">
                      {tr('watchVideoGalleryTitle')} ({allVideos.length})
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {activeVideoIdx + 1} / {allVideos.length}
                    </span>
                  </div>

                  <div className="rounded-xl overflow-hidden border border-slate-800">
                    {renderVideoPlayer(allVideos[activeVideoIdx] || allVideos[0])}
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {allVideos.map((vid, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveVideoIdx(idx);
                          setLightbox({ kind: 'video', index: idx });
                        }}
                        className={`relative w-28 h-16 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                          activeVideoIdx === idx
                            ? 'border-teal-500'
                            : 'border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {vid.thumb ? (
                          <img
                            src={vid.thumb}
                            alt={vid.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-800 flex items-center justify-center text-teal-400">
                            <Film className="w-5 h-5" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                          <Play className="w-4 h-4 fill-white" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Standard Grid for <3 Images, <3 Videos, and All Audio Attachments */}
              {(extraNonSlideshowImages.length > 0 ||
                extraNonSlideshowVideos.length > 0 ||
                allAudios.length > 0) && (
                <div className="border-t border-slate-800 pt-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-200">
                    {tr('watchAttachmentsTitle')}
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {extraNonSlideshowImages.map((img, idx) => (
                      <button
                        key={`img-${idx}`}
                        type="button"
                        onClick={() => {
                          const realIdx = allImages.findIndex((x) => x.src === img.src);
                          setLightbox({ kind: 'image', index: realIdx >= 0 ? realIdx : 0 });
                        }}
                        className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col text-right cursor-zoom-in group"
                      >
                        <div className="aspect-video w-full bg-black overflow-hidden">
                          <img
                            src={img.src}
                            alt={img.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        </div>
                        {img.label && img.label !== item.title && (
                          <div className="px-3.5 py-2.5 text-xs text-slate-300 border-t border-slate-800/80">
                            {img.label}
                          </div>
                        )}
                      </button>
                    ))}

                    {extraNonSlideshowVideos.map((vid, idx) => (
                      <div
                        key={`vid-${idx}`}
                        className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col"
                      >
                        {renderVideoPlayer(vid)}
                        {vid.label && vid.label !== item.title && (
                          <div className="px-3.5 py-2.5 text-xs text-slate-300 border-t border-slate-800/80">
                            {vid.label}
                          </div>
                        )}
                      </div>
                    ))}

                    {allAudios.map((aud, idx) => (
                      <div
                        key={`aud-${idx}`}
                        className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2 text-xs text-teal-400">
                          <Music className="w-4 h-4" />
                          <span>{aud.label || 'Audio'}</span>
                        </div>
                        <audio src={aud.src} controls className="w-full" />
                        {aud.kind === 'gdrive-audio' && aud.driveId && (
                          <a
                            href={`https://drive.google.com/file/d/${encodeURIComponent(
                              aud.driveId,
                            )}/view`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Drive</span>
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {renderChannelFooter()}

      {/* In-Page Lightbox Modal for Images & Videos */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-slate-900/90 text-white hover:bg-slate-800 flex items-center justify-center border border-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            className="max-w-5xl w-full flex items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            {((lightbox.kind === 'image' && allImages.length > 1) ||
              (lightbox.kind === 'video' && allVideos.length > 1)) && (
              <button
                type="button"
                onClick={() => {
                  const len =
                    lightbox.kind === 'image' ? allImages.length : allVideos.length;
                  setLightbox({
                    ...lightbox,
                    index: (lightbox.index - 1 + len) % len,
                  });
                }}
                className="w-10 h-10 rounded-full bg-slate-900/90 text-white hover:bg-slate-800 flex items-center justify-center border border-slate-700 shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            <div className="flex-1 bg-black rounded-xl overflow-hidden border border-slate-800">
              {lightbox.kind === 'image' ? (
                <img
                  src={allImages[lightbox.index]?.src}
                  alt={allImages[lightbox.index]?.label || item.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[82vh] w-full object-contain mx-auto"
                />
              ) : (
                renderVideoPlayer(allVideos[lightbox.index] || allVideos[0])
              )}
            </div>

            {((lightbox.kind === 'image' && allImages.length > 1) ||
              (lightbox.kind === 'video' && allVideos.length > 1)) && (
              <button
                type="button"
                onClick={() => {
                  const len =
                    lightbox.kind === 'image' ? allImages.length : allVideos.length;
                  setLightbox({
                    ...lightbox,
                    index: (lightbox.index + 1) % len,
                  });
                }}
                className="w-10 h-10 rounded-full bg-slate-900/90 text-white hover:bg-slate-800 flex items-center justify-center border border-slate-700 shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
