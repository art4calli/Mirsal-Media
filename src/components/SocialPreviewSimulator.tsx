import React, { useState } from 'react';
import {
  Code2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Play,
} from 'lucide-react';
import { MediaType, RedirectMode, SourceType } from '../types/mediaLink';

type PlatformTab = 'whatsapp' | 'telegram' | 'line' | 'facebook' | 'x' | 'discord';

interface SocialPreviewSimulatorProps {
  title: string;
  description: string;
  mediaType: MediaType;
  sourceType: SourceType;
  thumbnailUrl: string;
  resolvedMediaUrl: string;
  shareUrl: string;
  targetUrl?: string;
  redirectMode?: RedirectMode;
}

export const SocialPreviewSimulator: React.FC<SocialPreviewSimulatorProps> = ({
  title,
  description,
  mediaType,
  sourceType,
  thumbnailUrl,
  resolvedMediaUrl,
  shareUrl,
  targetUrl = '',
  redirectMode = 'page',
}) => {
  const [platform, setPlatform] = useState<PlatformTab>('whatsapp');
  const [showMeta, setShowMeta] = useState(false);
  const [imgError, setImgError] = useState(false);

  const displayTitle = title.trim() || 'عنوان الموضوع يظهر هنا في المحادثة';
  const displayDesc =
    description.trim() || 'وصف مختصر يشرح محتوى الفيديو أو الصورة لجذب المشاهدين عند إرسال الرابط.';
  const displayDomain = (() => {
    try {
      return new URL(shareUrl).host;
    } catch {
      return 'mirsal.vercel.app';
    }
  })();

  const isDirectMp4 =
    mediaType === 'video' && sourceType === 'direct' && /\.mp4(\?|$)/i.test(resolvedMediaUrl);

  const renderThumbVisual = (aspectClass: string) => {
    const showImage = Boolean(thumbnailUrl) && !imgError;

    return (
      <div className={`relative w-full ${aspectClass} bg-slate-900 overflow-hidden`}>
        {showImage ? (
          <img
            src={thumbnailUrl}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950 flex flex-col items-center justify-center gap-2 text-slate-300 p-4 text-center">
            {mediaType === 'video' ? (
              <Film className="w-8 h-8 text-teal-400" />
            ) : mediaType === 'link' ? (
              <ExternalLink className="w-8 h-8 text-teal-400" />
            ) : (
              <ImageIcon className="w-8 h-8 text-teal-400" />
            )}
            <span className="text-xs text-slate-300 max-w-xs truncate">{displayTitle}</span>
          </div>
        )}

        {mediaType === 'video' && (
          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25">
              <Play className="w-5 h-5 fill-white mr-0.5" />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">محاكي المعاينة في المحادثات</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            شاهد كيف سيظهر رابطك قبل إرساله إلى قنوات التواصل ومنصات النشر
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg" role="tablist">
          {(
            [
              { id: 'whatsapp', label: 'واتساب' },
              { id: 'telegram', label: 'تلغرام' },
              { id: 'line', label: 'لاين (LINE)' },
              { id: 'facebook', label: 'فيسبوك' },
              { id: 'x', label: 'إكس (X)' },
              { id: 'discord', label: 'ديسكورد' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={platform === tab.id}
              onClick={() => setPlatform(tab.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                platform === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* WhatsApp */}
      {platform === 'whatsapp' && (
        <div className="rounded-xl bg-[#EFEAE2] p-4 sm:p-5 border border-slate-200/80">
          <div className="max-w-sm mr-auto bg-[#D9FDD3] rounded-xl rounded-tr-sm p-2 shadow-sm space-y-2">
            <div className="rounded-lg overflow-hidden bg-white border border-black/5">
              {renderThumbVisual('aspect-video')}
              <div className="p-3 space-y-1">
                <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                  {displayTitle}
                </p>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {displayDesc}
                </p>
                <p className="text-[11px] text-slate-400 font-mono truncate pt-0.5" dir="ltr">
                  {displayDomain}
                </p>
              </div>
            </div>
            <div className="px-1 flex items-center justify-between gap-2">
              <span className="text-xs text-teal-800 underline font-mono truncate" dir="ltr">
                {shareUrl}
              </span>
              <span className="text-[10px] text-slate-500 tabular-nums shrink-0">20:45</span>
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-3 leading-relaxed">
            في واتساب: تظهر الصورة المصغرة الكبيرة والعنوان والوصف تلقائياً، وعند الضغط يفتح المحتوى أو الرابط المستهدف.
          </p>
        </div>
      )}

      {/* Telegram */}
      {platform === 'telegram' && (
        <div className="rounded-xl bg-[#E6EBEE] p-4 sm:p-5 border border-slate-200/80">
          <div className="max-w-sm mr-auto bg-white rounded-xl rounded-tr-sm p-3 shadow-sm space-y-2.5">
            <span className="block text-xs text-sky-600 underline font-mono truncate" dir="ltr">
              {shareUrl}
            </span>
            <div className="border-r-2 border-sky-500 pr-3 space-y-2">
              <div className="text-xs font-semibold text-sky-700">مِرسال · Mirsal</div>
              <p className="text-sm font-semibold text-slate-900 leading-snug">{displayTitle}</p>
              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{displayDesc}</p>
              <div className="rounded-lg overflow-hidden border border-slate-200">
                {renderThumbVisual('aspect-video')}
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {isDirectMp4
                  ? 'يدعم التشغيل المباشر داخل المحادثة (MP4)'
                  : mediaType === 'gif'
                    ? 'يدعم عرض الصورة المتحركة داخل المحادثة'
                    : 'بطاقة معاينة كبيرة تفتح صفحة الموضوع'}
              </span>
              <span className="tabular-nums">20:45</span>
            </div>
          </div>
        </div>
      )}

      {/* LINE */}
      {platform === 'line' && (
        <div className="rounded-xl bg-[#7494C0] p-4 sm:p-5">
          <div className="max-w-sm mr-auto bg-[#8DE055] rounded-2xl rounded-tr-sm p-2.5 shadow-sm space-y-2">
            <span className="block px-1 text-xs text-slate-900 underline font-mono truncate" dir="ltr">
              {shareUrl.includes('?') ? `${shareUrl}&openExternalBrowser=1` : `${shareUrl}?openExternalBrowser=1`}
            </span>
            <div className="bg-white rounded-xl overflow-hidden border border-black/5">
              {renderThumbVisual('aspect-video')}
              <div className="p-3 space-y-1">
                <p className="text-sm font-semibold text-slate-900 line-clamp-2">{displayTitle}</p>
                <p className="text-xs text-slate-600 line-clamp-2">{displayDesc}</p>
                <p className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
                  {displayDomain}
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-white/95 mt-3 leading-relaxed">
            في لاين (LINE): إضافة <span className="font-mono">?openExternalBrowser=1</span> تجعل التطبيق يفتح الرابط في Chrome أو Safari الخارجي مباشرة بدلاً من المتصفح الداخلي.
          </p>
        </div>
      )}

      {/* Facebook */}
      {platform === 'facebook' && (
        <div className="rounded-xl bg-[#F0F2F5] p-4 sm:p-5 border border-slate-200/80">
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
            {renderThumbVisual('aspect-[1.91/1]')}
            <div className="bg-[#F2F3F5] px-3.5 py-2.5 border-t border-slate-200 space-y-1">
              <p className="text-[11px] text-slate-500 font-mono uppercase truncate" dir="ltr">
                {displayDomain}
              </p>
              <p className="text-sm font-semibold text-slate-900 line-clamp-1">{displayTitle}</p>
              <p className="text-xs text-slate-600 line-clamp-1">{displayDesc}</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-3 leading-relaxed">
            في فيسبوك: يظهر الرابط كبطاقة عريضة (1.91:1) مع اسم النطاق والعنوان والوصف أسفل الصورة.
          </p>
        </div>
      )}

      {/* X (Twitter) */}
      {platform === 'x' && (
        <div className="rounded-xl bg-white p-4 sm:p-5 border border-slate-200">
          <div className="max-w-md mx-auto space-y-2">
            <div className="rounded-2xl overflow-hidden border border-slate-200 relative">
              {renderThumbVisual('aspect-video')}
              <div className="bg-white px-3.5 py-2.5 border-t border-slate-200 space-y-0.5">
                <p className="text-[11px] text-slate-500 font-mono truncate" dir="ltr">
                  {displayDomain}
                </p>
                <p className="text-sm font-medium text-slate-900 line-clamp-1">{displayTitle}</p>
                <p className="text-xs text-slate-500 line-clamp-1">{displayDesc}</p>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-3 leading-relaxed">
            في إكس (X): تعتمد المنصة على وسم <span className="font-mono">twitter:card</span> لإظهار البطاقة الكبيرة مع الصورة والعنوان.
          </p>
        </div>
      )}

      {/* Discord */}
      {platform === 'discord' && (
        <div className="rounded-xl bg-[#313338] p-4 sm:p-5 text-slate-100">
          <div className="max-w-md space-y-2">
            <span className="block text-xs text-[#00A8FC] underline font-mono truncate" dir="ltr">
              {shareUrl}
            </span>
            <div className="bg-[#2B2D31] border border-[#1E1F22] rounded-lg p-3 space-y-2">
              <p className="text-xs text-slate-400">مِرسال · Mirsal</p>
              <p className="text-sm font-semibold text-[#00A8FC] leading-snug">{displayTitle}</p>
              <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">{displayDesc}</p>
              <div className="rounded-md overflow-hidden border border-white/10">
                {renderThumbVisual('aspect-video')}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-300 mt-3 leading-relaxed">
            في ديسكورد: يدعم عرض البطاقات الغنية وتشغيل ملفات MP4 وGIF المباشرة داخل المحادثة فوراً.
          </p>
        </div>
      )}

      {mediaType === 'link' && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span>
            سلوك النقر:{' '}
            <strong>
              {redirectMode === 'instant' ? 'تحويل فوري عند النقر' : 'فتح صفحة مع زر انتقال'}
            </strong>
          </span>
          {targetUrl.trim() && (
            <span className="font-mono text-[11px] text-teal-800 truncate max-w-[260px]" dir="ltr">
              → {targetUrl.trim()}
            </span>
          )}
        </div>
      )}

      {/* Expandable Open Graph Inspector */}
      <div className="border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => setShowMeta((v) => !v)}
          className="flex items-center justify-between w-full text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors py-1 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <Code2 className="w-4 h-4 text-teal-700" />
            <span>معاينة وسوم Open Graph لجميع المنصات</span>
          </span>
          {showMeta ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showMeta && (
          <pre
            dir="ltr"
            className="mt-2.5 p-3 rounded-lg bg-slate-900 text-slate-200 text-[11px] leading-relaxed overflow-x-auto font-mono"
          >
            {[
              `<meta property="og:title" content="${displayTitle}" />`,
              `<meta property="og:description" content="${displayDesc}" />`,
              `<meta property="og:image" content="${thumbnailUrl || '(auto-generated)'}" />`,
              `<meta property="og:type" content="${mediaType === 'video' ? 'video.other' : 'website'}" />`,
              mediaType === 'video'
                ? `<meta property="og:video" content="${resolvedMediaUrl || '(video-url)'}" />`
                : null,
              `<meta name="twitter:card" content="summary_large_image" />`,
            ]
              .filter(Boolean)
              .join('\n')}
          </pre>
        )}
      </div>
    </div>
  );
};
