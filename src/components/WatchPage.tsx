import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Music,
  Share2,
} from 'lucide-react';
import { getPublicMediaLink } from '../lib/linksService';
import { buildLineExternalUrl, resolveAttachmentMedia } from '../lib/mediaParser';
import { MediaLink } from '../types/mediaLink';

interface WatchPageProps {
  linkId: string;
  previewLink?: MediaLink | null;
  onBackToStudio: () => void;
}

export const WatchPage: React.FC<WatchPageProps> = ({
  linkId,
  previewLink = null,
  onBackToStudio,
}) => {
  const [item, setItem] = useState<MediaLink | null>(previewLink);
  const [loading, setLoading] = useState(!previewLink);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLine, setCopiedLine] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [drivePlayerMode, setDrivePlayerMode] = useState<'embed' | 'direct'>('embed');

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
        } else {
          setItem(res);
          document.title = `${res.title} — مِرسال`;
          if (
            res.mediaType === 'link' &&
            res.redirectMode === 'instant' &&
            /^https?:\/\//i.test(res.targetUrl)
          ) {
            window.location.replace(res.targetUrl);
            return;
          }
          setLoading(false);
        }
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
  }, [linkId, previewLink]);

  const currentUrl =
    typeof window !== 'undefined'
      ? previewLink
        ? `${window.location.origin}/v/${previewLink.id}`
        : window.location.href
      : '';

  const cleanWatchUrl =
    typeof window !== 'undefined' && item
      ? `${window.location.origin}/v/${item.id}`
      : currentUrl;

  const lineWatchUrl = buildLineExternalUrl(cleanWatchUrl);

  const handleCopy = async () => {
    if (!cleanWatchUrl) return;
    try {
      await navigator.clipboard.writeText(cleanWatchUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyLine = async () => {
    if (!lineWatchUrl) return;
    try {
      await navigator.clipboard.writeText(lineWatchUrl);
      setCopiedLine(true);
      setTimeout(() => setCopiedLine(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="max-w-4xl w-full space-y-4">
          <div className="aspect-video w-full rounded-xl bg-slate-900 animate-pulse" />
          <div className="h-7 w-2/3 bg-slate-900 rounded animate-pulse" />
          <div className="h-4 w-1/2 bg-slate-900 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <Film className="w-10 h-10 text-teal-400 mx-auto" />
          <h1 className="text-xl font-semibold">هذا الرابط غير موجود أو تم حذفه</h1>
          <p className="text-sm text-slate-400">
            تأكد من صحة الرابط أو ارجع إلى الاستوديو لإنشاء رابط مشاركة جديد.
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للاستوديو</span>
          </button>
        </div>
      </div>
    );
  }

  const encodedUrl = encodeURIComponent(cleanWatchUrl);
  const encodedLineUrl = encodeURIComponent(lineWatchUrl);
  const encodedTitle = encodeURIComponent(item.title);
  const typeLabel =
    item.mediaType === 'video'
      ? 'فيديو'
      : item.mediaType === 'gif'
        ? 'صورة متحركة GIF'
        : item.mediaType === 'link'
          ? 'بطاقة رابط خارجي'
          : 'صورة';
  const sourceLabel =
    item.sourceType === 'gdrive'
      ? 'Google Drive'
      : item.sourceType === 'youtube'
        ? 'YouTube'
        : 'رابط مباشر';

  if (
    item.mediaType === 'link' &&
    item.redirectMode === 'instant' &&
    !previewLink &&
    /^https?:\/\//i.test(item.targetUrl)
  ) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <ExternalLink className="w-9 h-9 text-teal-400 mx-auto" />
          <h1 className="text-lg font-semibold leading-snug">{item.title}</h1>
          <p className="text-xs text-slate-400">جاري تحويلك تلقائياً إلى الرابط المطلوب...</p>
          <a
            href={item.targetUrl}
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            <span>الانتقال الآن</span>
          </a>
        </div>
      </div>
    );
  }

  const attachments = item.attachments || [];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToStudio}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            مِرسال
          </button>

          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>إنشاء رابط جديد</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {previewLink && (
          <div className="bg-teal-950/60 border border-teal-800/70 rounded-lg px-4 py-2.5 text-xs text-teal-200 flex items-center justify-between gap-4">
            <span>معاينة محلية لصفحة المشاهدة قبل الحفظ النهائي</span>
            <button
              type="button"
              onClick={onBackToStudio}
              className="underline font-medium hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              تعديل في الاستوديو
            </button>
          </div>
        )}

        {/* Primary Media Stage */}
        <div className="rounded-xl overflow-hidden bg-black border border-slate-800">
          {item.mediaType === 'video' && item.sourceType === 'youtube' ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={item.resolvedMediaUrl}
                title={item.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          ) : item.mediaType === 'video' && item.sourceType === 'gdrive' ? (
            <div>
              <div className="aspect-video w-full bg-black">
                {drivePlayerMode === 'embed' ? (
                  <iframe
                    src={item.resolvedMediaUrl}
                    title={item.title}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={`https://drive.usercontent.google.com/download?id=${encodeURIComponent(
                      item.gdriveFileId,
                    )}&export=download&confirm=t`}
                    poster={item.thumbnailUrl || undefined}
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                  />
                )}
              </div>
              <div className="bg-slate-900 border-t border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  في حال تعذر التشغيل داخل الإطار، جرب المشغل البديل أو افتح المصدر مباشرة:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDrivePlayerMode((m) => (m === 'embed' ? 'direct' : 'embed'))
                    }
                    className="px-3 py-1.5 font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {drivePlayerMode === 'embed'
                      ? 'تجربة المشغل المباشر'
                      : 'العودة لمشغل Drive'}
                  </button>
                  <a
                    href={`https://drive.google.com/file/d/${encodeURIComponent(
                      item.gdriveFileId,
                    )}/view`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium bg-teal-700 hover:bg-teal-600 text-white rounded-md transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح الفيديو في Drive</span>
                  </a>
                </div>
              </div>
            </div>
          ) : item.mediaType === 'video' ? (
            <div className="aspect-video w-full bg-black">
              <video
                src={item.resolvedMediaUrl}
                poster={item.thumbnailUrl || undefined}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          ) : !imgError ? (
            <div className="max-h-[75vh] w-full flex items-center justify-center bg-slate-950">
              <img
                src={item.resolvedMediaUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="max-h-[75vh] w-auto max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-3 text-slate-400 p-6">
              <ImageIcon className="w-10 h-10 text-teal-400" />
              <p className="text-sm text-center">
                تعذر عرض الصورة مباشرة. تأكد من ضبط مشاركة الملف للعامة ثم افتحه من الرابط الأصلي.
              </p>
              <a
                href={item.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-800 text-white rounded-lg hover:bg-slate-700"
              >
                <ExternalLink className="w-4 h-4" />
                <span>فتح المصدر الأصلي</span>
              </a>
            </div>
          )}
        </div>

        {/* Topic Info & Actions */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{typeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{sourceLabel}</span>
                {item.createdAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString('ar-SA')}
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white leading-snug text-balance">
                {item.title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyLine}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLine ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLine ? 'نُسخ للاين' : 'نسخ للاين (متصفح خارجي)'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'تم النسخ' : 'نسخ عادي'}</span>
              </button>

              <a
                href={item.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
                <span>المصدر الأصلي</span>
              </a>
            </div>
          </div>

          {item.description && (
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line border-t border-slate-800 pt-4">
              {item.description}
            </p>
          )}

          {item.mediaType === 'link' && /^https?:\/\//i.test(item.targetUrl) && (
            <div className="border-t border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs text-slate-400">
                  {item.redirectMode === 'instant'
                    ? 'معاينة: عند فتح الرابط الحقيقي سيتم التحويل تلقائياً إلى:'
                    : 'الرابط الخارجي المرفق بهذا الموضوع:'}
                </p>
                <p className="text-xs font-mono text-teal-400 truncate" dir="ltr">
                  {item.targetUrl}
                </p>
              </div>
              <a
                href={item.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
                <span>الانتقال إلى الرابط</span>
              </a>
            </div>
          )}

          {/* Extra Media Attachments */}
          {attachments.length > 0 && (
            <div className="border-t border-slate-800 pt-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-200">
                مرفقات إضافية ({attachments.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {attachments.map((att, idx) => {
                  const resolved = resolveAttachmentMedia(att);
                  return (
                    <div
                      key={idx}
                      className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col"
                    >
                      {att.type === 'image' && (
                        <a
                          href={resolved.src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block aspect-video bg-black overflow-hidden"
                        >
                          <img
                            src={resolved.src}
                            alt={att.label || `مرفق ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                          />
                        </a>
                      )}

                      {att.type === 'video' && (
                        <div className="aspect-video bg-black">
                          {resolved.kind === 'youtube' || resolved.kind === 'gdrive-video' ? (
                            <iframe
                              src={resolved.src}
                              title={att.label || `فيديو ${idx + 1}`}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          ) : (
                            <video
                              src={resolved.src}
                              controls
                              playsInline
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>
                      )}

                      {att.type === 'audio' && (
                        <div className="p-4 space-y-3 bg-slate-900/50">
                          <div className="flex items-center gap-2 text-xs text-teal-400">
                            <Music className="w-4 h-4" />
                            <span>ملف صوتي</span>
                          </div>
                          <audio src={resolved.src} controls className="w-full" />
                          {resolved.kind === 'gdrive-audio' && (
                            <a
                              href={`https://drive.google.com/file/d/${encodeURIComponent(
                                resolved.driveId,
                              )}/view`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>فتح الصوت في Google Drive</span>
                            </a>
                          )}
                        </div>
                      )}

                      {att.label && (
                        <div className="px-3.5 py-2.5 text-xs text-slate-300 border-t border-slate-800/80">
                          {att.label}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!previewLink && (
            <div className="border-t border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                <Share2 className="w-4 h-4" />
                <span>مشاركة سريعة في المنصات:</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  واتساب
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  تلغرام
                </a>
                <a
                  href={`https://social-plugins.line.me/lineit/share?url=${encodedLineUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  لاين (LINE)
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  فيسبوك
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  إكس (X)
                </a>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
