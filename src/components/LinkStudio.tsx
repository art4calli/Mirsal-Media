import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Megaphone,
  Music,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildLineExternalUrl,
  inferMediaTypeFromUrl,
  parseMediaInput,
} from '../lib/mediaParser';
import { createMediaLink, resolveCtaType, updateMediaLink } from '../lib/linksService';
import {
  AttachmentType,
  CtaType,
  EMPTY_LINK_TRANSLATIONS,
  EMPTY_SOURCE_STATS,
  LINK_CONSTRAINTS,
  MediaAttachment,
  MediaLink,
  MediaType,
  RedirectMode,
} from '../types/mediaLink';
import { QrCodeModal } from './QrCodeModal';
import { SocialPreviewSimulator } from './SocialPreviewSimulator';

interface LinkStudioProps {
  user: User | null;
  authReady: boolean;
  editingLink: MediaLink | null;
  onCancelEdit: () => void;
  onSaved: (link: MediaLink, isNew: boolean) => void;
  onPreviewWatch: (draftLink: MediaLink) => void;
  onRequireSignIn: () => Promise<{ user: User | null; error: string | null }>;
}

const DEMO_PRESETS: Array<{
  label: string;
  title: string;
  description: string;
  mediaType: MediaType;
  originalUrl: string;
  customThumbnailUrl: string;
  targetUrl: string;
  redirectMode: RedirectMode;
}> = [
  {
    label: 'نموذج فيديو مباشر (MP4)',
    title: 'جولة في استوديو الإنتاج والمونتاج الاحترافي',
    description:
      'عرض سريع لتجهيزات الاستوديو والإضاءة السينمائية وكيفية ضبط المعاينة قبل النشر.',
    mediaType: 'video',
    originalUrl:
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    customThumbnailUrl: '/src/assets/images/demo_studio_reel_1797050447197.jpg',
    targetUrl: '',
    redirectMode: 'page',
  },
  {
    label: 'نموذج بطاقة رابط خارجي',
    title: 'اطّلع على تفاصيل التصميم المعماري الكامل في الموقع',
    description:
      'تظهر هذه الصورة في المحادثة وعند النقر عليها يتم توجيه الزائر مباشرة إلى الرابط الخارجي.',
    mediaType: 'link',
    originalUrl: '/src/assets/images/demo_visual_showcase_1797050449068.jpg',
    customThumbnailUrl: '',
    targetUrl: 'https://example.com',
    redirectMode: 'instant',
  },
];

function formatDateTimeLocal(ms: number): string {
  if (!ms || ms <= 0) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export const LinkStudio: React.FC<LinkStudioProps> = ({
  user,
  authReady,
  editingLink,
  onCancelEdit,
  onSaved,
  onPreviewWatch,
  onRequireSignIn,
}) => {
  const [originalUrl, setOriginalUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('video');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [customThumbnailUrl, setCustomThumbnailUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [redirectMode, setRedirectMode] = useState<RedirectMode>('instant');
  const [ctaUrl, setCtaUrl] = useState('');
  const [ctaType, setCtaType] = useState<CtaType>('page');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSavedLink, setLastSavedLink] = useState<MediaLink | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedLineUrl, setCopiedLineUrl] = useState(false);
  const [copiedPromo, setCopiedPromo] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    if (editingLink) {
      setOriginalUrl(editingLink.originalUrl);
      setMediaType(editingLink.mediaType);
      setTitle(editingLink.title);
      setDescription(editingLink.description);
      setTargetUrl(editingLink.targetUrl || '');
      setRedirectMode(editingLink.redirectMode || 'page');
      setCtaUrl(editingLink.ctaUrl || '');
      setCtaType(
        editingLink.ctaType === 'pdf'
          ? 'pdf'
          : editingLink.ctaType === 'page'
            ? 'page'
            : 'page',
      );
      setExpiresAtInput(formatDateTimeLocal(editingLink.expiresAt || 0));
      setAttachments(editingLink.attachments || []);
      setCustomThumbnailUrl(
        (editingLink.sourceType === 'gdrive' &&
          editingLink.thumbnailUrl === `/api/media/thumb/${editingLink.gdriveFileId}.jpg`) ||
          (editingLink.sourceType === 'youtube' &&
            editingLink.thumbnailUrl.includes('i.ytimg.com/vi/'))
          ? ''
          : editingLink.thumbnailUrl,
      );
      setErrorMsg(null);
      setLastSavedLink(null);
    }
  }, [editingLink]);

  const parsed = useMemo(
    () => parseMediaInput(originalUrl, mediaType, customThumbnailUrl, targetUrl),
    [originalUrl, mediaType, customThumbnailUrl, targetUrl],
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://mirsal.vercel.app';

  const previewShareId = editingLink?.id || lastSavedLink?.id || 'demo1234';
  const liveShareUrl = `${origin}/v/${previewShareId}`;

  const expiresAtMs = useMemo(() => {
    if (!expiresAtInput) return 0;
    const ms = new Date(expiresAtInput).getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }, [expiresAtInput]);

  const absoluteThumbForSimulator = useMemo(() => {
    if (!parsed.thumbnailUrl) return '';
    if (parsed.thumbnailUrl.startsWith('/')) {
      return `${origin}${parsed.thumbnailUrl}`;
    }
    return parsed.thumbnailUrl;
  }, [parsed.thumbnailUrl, origin]);

  const handleUrlChange = (val: string) => {
    setOriginalUrl(val);
    setErrorMsg(null);
    if (mediaType !== 'link') {
      const inferred = inferMediaTypeFromUrl(val, mediaType);
      if (val.trim() && inferred !== mediaType) {
        setMediaType(inferred);
      }
    }
  };

  const handleTargetOrCtaChange = (val: string, isTarget: boolean) => {
    if (isTarget) {
      setTargetUrl(val);
    } else {
      setCtaUrl(val);
    }
    if (/\.pdf(\?|$|#)/i.test(val.trim())) {
      setCtaType('pdf');
    } else if (val.trim() && ctaType === 'none') {
      setCtaType('page');
    }
  };

  const applyExpiryPreset = (hours: number) => {
    if (hours <= 0) {
      setExpiresAtInput('');
      return;
    }
    setExpiresAtInput(formatDateTimeLocal(Date.now() + hours * 3600 * 1000));
  };

  const applyDemoPreset = (preset: (typeof DEMO_PRESETS)[number]) => {
    const absoluteUrl = preset.originalUrl.startsWith('/')
      ? `${origin}${preset.originalUrl}`
      : preset.originalUrl;
    const absoluteThumb = preset.customThumbnailUrl.startsWith('/')
      ? `${origin}${preset.customThumbnailUrl}`
      : preset.customThumbnailUrl;

    setOriginalUrl(absoluteUrl);
    setMediaType(preset.mediaType);
    setTitle(preset.title);
    setDescription(preset.description);
    setCustomThumbnailUrl(absoluteThumb);
    setTargetUrl(preset.targetUrl);
    setRedirectMode(preset.redirectMode);
    setCtaUrl('');
    setCtaType('page');
    setExpiresAtInput('');
    setAttachments([]);
    setErrorMsg(null);
  };

  const handleAddAttachment = () => {
    if (attachments.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS) return;
    setAttachments((prev) => [...prev, { type: 'image', url: '', label: '' }]);
  };

  const handleUpdateAttachment = (index: number, patch: Partial<MediaAttachment>) => {
    setAttachments((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleOpenPreviewWatch = () => {
    if (!parsed.isValid) {
      setErrorMsg(parsed.errorMessage || 'أدخل رابطاً صالحاً للمعاينة.');
      return;
    }
    const cleanAttachments = attachments
      .filter((a) => a.url.trim().length > 0)
      .map((a) => ({
        type: a.type,
        url: a.url.trim(),
        label: a.label.trim(),
      }));

    const effectiveCtaUrl = mediaType === 'link' ? '' : ctaUrl.trim();
    const effectiveCtaType = resolveCtaType(
      mediaType === 'link' ? targetUrl : effectiveCtaUrl,
      ctaType,
    );

    onPreviewWatch({
      id: previewShareId,
      ownerId: user?.uid || 'preview',
      title: title.trim() || 'معاينة الموضوع',
      description: description.trim(),
      mediaType: parsed.mediaType,
      sourceType: parsed.sourceType,
      originalUrl: originalUrl.trim(),
      gdriveFileId: parsed.gdriveFileId,
      resolvedMediaUrl: parsed.resolvedMediaUrl,
      thumbnailUrl: parsed.thumbnailUrl,
      targetUrl: parsed.targetUrl,
      redirectMode: mediaType === 'link' ? redirectMode : 'page',
      attachments: cleanAttachments,
      isHidden: editingLink?.isHidden ?? false,
      expiresAt: expiresAtMs,
      ctaUrl: effectiveCtaUrl,
      ctaType: effectiveCtaType,
      translations: editingLink?.translations ?? EMPTY_LINK_TRANSLATIONS,
      viewsCount: editingLink?.viewsCount ?? 0,
      clicksCount: editingLink?.clicksCount ?? 0,
      sourceStats: editingLink?.sourceStats ?? { ...EMPTY_SOURCE_STATS },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!parsed.isValid) {
      setErrorMsg(parsed.errorMessage || 'يرجى التحقق من الرابط المدخل.');
      return;
    }

    if (!title.trim()) {
      setErrorMsg('يرجى كتابة عنوان الموضوع.');
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      const signInResult = await onRequireSignIn();
      activeUser = signInResult.user;
      if (!activeUser) {
        setErrorMsg(
          signInResult.error ||
            'يرجى تسجيل الدخول بحساب Google لحفظ الرابط وتوليد رابط مشاركة عام.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const activeAttachments =
        mediaType === 'link' && redirectMode === 'instant' ? [] : attachments;
      const effectiveCtaUrl =
        mediaType === 'link' ? '' : ctaUrl.trim();
      const effectiveCtaType = resolveCtaType(
        mediaType === 'link' ? targetUrl : effectiveCtaUrl,
        ctaType,
      );

      const draftPayload = {
        title,
        description,
        mediaType,
        originalUrl,
        customThumbnailUrl: mediaType === 'link' ? '' : customThumbnailUrl,
        targetUrl: mediaType === 'link' ? targetUrl : '',
        redirectMode: mediaType === 'link' ? redirectMode : ('page' as RedirectMode),
        attachments: activeAttachments,
        expiresAt: expiresAtMs,
        ctaUrl: effectiveCtaUrl,
        ctaType: effectiveCtaType,
        translations: editingLink?.translations ?? EMPTY_LINK_TRANSLATIONS,
      };

      if (editingLink) {
        const updates = await updateMediaLink(editingLink, draftPayload);
        const updatedItem: MediaLink = { ...editingLink, ...updates };
        setLastSavedLink(updatedItem);
        onSaved(updatedItem, false);
      } else {
        const created = await createMediaLink(activeUser.uid, draftPayload);
        setLastSavedLink(created);
        onSaved(created, true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الرابط. حاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const savedShareUrl = lastSavedLink ? `${origin}/v/${lastSavedLink.id}` : liveShareUrl;
  const savedLineShareUrl = buildLineExternalUrl(
    savedShareUrl.includes('?') ? `${savedShareUrl}&via=line` : `${savedShareUrl}?via=line`,
  );

  const handleCopyGenerated = async () => {
    if (!lastSavedLink) return;
    try {
      await navigator.clipboard.writeText(savedShareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyLineGenerated = async () => {
    if (!lastSavedLink) return;
    try {
      await navigator.clipboard.writeText(savedLineShareUrl);
      setCopiedLineUrl(true);
      setTimeout(() => setCopiedLineUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyPromoTemplate = async () => {
    const activeTitle = (lastSavedLink?.title || title).trim() || 'عرض خاص';
    const activeDesc = (lastSavedLink?.description || description).trim();
    const msgLines = [
      activeTitle,
      activeDesc ? activeDesc : null,
      '',
      `رابط المشاهدة والتفاصيل:\n${savedLineShareUrl}`,
    ].filter((l) => l !== null);

    try {
      await navigator.clipboard.writeText(msgLines.join('\n'));
      setCopiedPromo(true);
      setTimeout(() => setCopiedPromo(false), 2000);
    } catch {
      // Ignore
    }
  };

  const resetForm = () => {
    setOriginalUrl('');
    setTitle('');
    setDescription('');
    setCustomThumbnailUrl('');
    setTargetUrl('');
    setRedirectMode('instant');
    setCtaUrl('');
    setCtaType('page');
    setExpiresAtInput('');
    setAttachments([]);
    setMediaType('video');
    setErrorMsg(null);
    setLastSavedLink(null);
    onCancelEdit();
  };

  const showAttachmentsSection = !(mediaType === 'link' && redirectMode === 'instant');

  return (
    <section id="studio" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Form Column */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {editingLink ? 'تعديل رابط الموضوع' : 'إنشاء رابط إعلاني ذكي'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              يدعم يوتيوب، Google Drive، الروابط المباشرة، ملفات PDF، ومؤقتات العروض
            </p>
          </div>
          {editingLink && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء التعديل</span>
            </button>
          )}
        </div>

        {/* Quick Demo Presets */}
        {!editingLink && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">تجربة سريعة:</span>
            {DEMO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyDemoPreset(preset)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Media Type Selector */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800">نوع البطاقة / المحتوى</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { value: 'video', label: 'فيديو', icon: Film },
                  { value: 'image', label: 'صورة ثابتة', icon: ImageIcon },
                  { value: 'gif', label: 'صورة GIF', icon: ImageIcon },
                  { value: 'link', label: 'رابط خارجي', icon: ExternalLink },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setMediaType(value);
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mediaType === value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Source Image / Media URL */}
          <div className="space-y-2">
            <label htmlFor="media-url" className="block text-sm font-medium text-slate-800">
              {mediaType === 'link'
                ? 'رابط الصورة الظاهرة في المحادثة (Google Drive أو رابط صورة مباشر)'
                : 'رابط الفيديو أو الصورة (يدعم يوتيوب، Google Drive، والروابط المباشرة)'}
            </label>
            <div className="relative">
              <input
                id="media-url"
                type="url"
                dir="ltr"
                value={originalUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder={
                  mediaType === 'link'
                    ? 'https://drive.google.com/file/d/.../view  أو  https://example.com/cover.jpg'
                    : 'https://youtube.com/watch?v=...  أو  https://drive.google.com/...'
                }
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700 font-mono text-slate-800 placeholder:text-slate-400"
              />
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {originalUrl.trim() && parsed.sourceType === 'youtube' && parsed.youtubeVideoId && (
              <p className="text-xs text-teal-800 leading-relaxed">
                تم التعرف على فيديو يوتيوب · المعرف:{' '}
                <span className="font-mono">{parsed.youtubeVideoId}</span> · تم جلب صورة الغلاف تلقائياً.
              </p>
            )}
            {originalUrl.trim() && parsed.sourceType === 'gdrive' && parsed.gdriveFileId && (
              <p className="text-xs text-teal-800 leading-relaxed">
                تم التعرف على رابط Google Drive · المعرف:{' '}
                <span className="font-mono">{parsed.gdriveFileId}</span> · تأكد أن المشاركة على «أي شخص لديه الرابط».
              </p>
            )}
            {originalUrl.trim() && parsed.sourceType === 'direct' && parsed.canInlinePlayInTelegram && (
              <p className="text-xs text-slate-600 leading-relaxed">
                رابط مباشر · صيغة MP4 تدعم التشغيل المباشر داخل تلغرام وديسكورد.
              </p>
            )}
          </div>

          {/* Destination URL & Click Behavior for Link Cards */}
          {mediaType === 'link' && (
            <div className="space-y-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="space-y-2">
                <label htmlFor="target-url" className="block text-sm font-medium text-slate-800">
                  الرابط الخارجي المستهدف أو رابط ملف PDF
                </label>
                <div className="relative">
                  <input
                    id="target-url"
                    type="url"
                    dir="ltr"
                    value={targetUrl}
                    onChange={(e) => handleTargetOrCtaChange(e.target.value, true)}
                    placeholder="https://your-site.com/offer  أو  https://example.com/catalog.pdf"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700 font-mono text-slate-800 placeholder:text-slate-400"
                  />
                  <ExternalLink className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">
                    سلوك النقر في المحادثة
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setRedirectMode('instant')}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        redirectMode === 'instant'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      فتح فوري
                    </button>
                    <button
                      type="button"
                      onClick={() => setRedirectMode('page')}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        redirectMode === 'page'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      فتح صفحة
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">
                    نوع الزر داخل الصفحة
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCtaType('page')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        ctaType !== 'pdf'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>فتح صفحة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCtaType('pdf')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        ctaType === 'pdf'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      <span>ملف PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Topic Title */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="topic-title" className="block text-sm font-medium text-slate-800">
                الموضوع (العنوان)
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {title.length} / {LINK_CONSTRAINTS.TITLE_MAX}
              </span>
            </div>
            <input
              id="topic-title"
              type="text"
              maxLength={LINK_CONSTRAINTS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: عرض خاص لفترة محدودة — خصم 30%"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700 text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="topic-desc" className="block text-sm font-medium text-slate-800">
                الوصف
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {description.length} / {LINK_CONSTRAINTS.DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="topic-desc"
              rows={3}
              maxLength={LINK_CONSTRAINTS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="وصف مختصر يظهر أسفل العنوان في بطاقة المعاينة..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700 text-slate-900 placeholder:text-slate-400 resize-y"
            />
            <p className="text-[11px] text-slate-500">
              عند حفظ الرابط، ينتقل العنوان والوصف تلقائياً إلى تبويب «الإعدادات ← ترجمة ← نصوص متغيرة» لترجمته للإنجليزية والتايلاندية.
            </p>
          </div>

          {/* Optional External Page / PDF Button for Video/Image/GIF */}
          {mediaType !== 'link' && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cta-url" className="text-xs font-medium text-slate-800">
                  رابط خارجي إضافي أو ملف PDF يظهر كزر أسفل المحتوى (اختياري)
                </label>
                <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-md">
                  <button
                    type="button"
                    onClick={() => setCtaType('page')}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      ctaType !== 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    فتح صفحة
                  </button>
                  <button
                    type="button"
                    onClick={() => setCtaType('pdf')}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      ctaType === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    ملف PDF
                  </button>
                </div>
              </div>
              <input
                id="cta-url"
                type="url"
                dir="ltr"
                value={ctaUrl}
                onChange={(e) => handleTargetOrCtaChange(e.target.value, false)}
                placeholder="https://example.com/offer  أو  https://example.com/catalog.pdf"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono text-slate-800"
              />
            </div>
          )}

          {/* Optional Offer Countdown / Expiry */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                <Clock className="w-3.5 h-3.5 text-teal-700" />
                <span>مؤقت العرض / تاريخ انتهاء الإعلان (اختياري)</span>
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: 'بدون مؤقت', hours: 0 },
                  { label: '+24 ساعة', hours: 24 },
                  { label: '+3 أيام', hours: 72 },
                  { label: '+7 أيام', hours: 168 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyExpiryPreset(preset.hours)}
                    className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="datetime-local"
              dir="ltr"
              value={expiresAtInput}
              onChange={(e) => setExpiresAtInput(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono text-slate-800"
            />
          </div>

          {/* Optional Custom Thumbnail */}
          {mediaType !== 'link' && (
            <div className="space-y-2">
              <label htmlFor="custom-thumb" className="block text-sm font-medium text-slate-800">
                صورة الغلاف المخصصة (اختياري — JPG / PNG / GIF أو رابط Drive)
              </label>
              <input
                id="custom-thumb"
                type="url"
                dir="ltr"
                value={customThumbnailUrl}
                onChange={(e) => setCustomThumbnailUrl(e.target.value)}
                placeholder="اتركه فارغاً لاستخراج صورة الغلاف تلقائياً"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700 font-mono text-slate-800 placeholder:text-slate-400"
              />
            </div>
          )}

          {/* Extra Media Attachments (Images, Videos, Audio) */}
          {showAttachmentsSection && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-slate-800">
                    مرفقات إضافية داخل الصفحة (اختياري)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    أضف 3 صور أو 3 فيديوهات فأكثر لتتحول تلقائياً إلى معرض سلايد شو مع التكبير ({attachments.length}/{LINK_CONSTRAINTS.MAX_ATTACHMENTS})
                  </p>
                </div>
                <button
                  type="button"
                  disabled={attachments.length >= LINK_CONSTRAINTS.MAX_ATTACHMENTS}
                  onClick={handleAddAttachment}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة مرفق</span>
                </button>
              </div>

              {attachments.length > 0 && (
                <div className="space-y-3">
                  {attachments.map((att, index) => (
                    <div
                      key={index}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                          {(
                            [
                              { value: 'image', label: 'صورة', icon: ImageIcon },
                              { value: 'video', label: 'فيديو', icon: Film },
                              { value: 'audio', label: 'صوت', icon: Music },
                            ] as const
                          ).map(({ value, label, icon: Icon }) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() =>
                                handleUpdateAttachment(index, { type: value as AttachmentType })
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                att.type === value
                                  ? 'bg-white text-slate-900 shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(index)}
                          title="إزالة المرفق"
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <input
                        type="url"
                        dir="ltr"
                        value={att.url}
                        onChange={(e) => handleUpdateAttachment(index, { url: e.target.value })}
                        placeholder={
                          att.type === 'audio'
                            ? 'https://example.com/audio.mp3 أو رابط صوت من Drive'
                            : att.type === 'video'
                              ? 'رابط يوتيوب أو Drive أو MP4'
                              : 'رابط صورة مباشرة أو من Google Drive'
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono text-slate-800"
                      />

                      <input
                        type="text"
                        maxLength={LINK_CONSTRAINTS.ATTACHMENT_LABEL_MAX}
                        value={att.label}
                        onChange={(e) => handleUpdateAttachment(index, { label: e.target.value })}
                        placeholder="وصف مختصر للمرفق (اختياري)"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 text-slate-800"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting || !authReady}
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {editingLink
                  ? 'حفظ التعديلات'
                  : user
                    ? 'حفظ وتوليد رابط المشاركة'
                    : 'تسجيل الدخول وحفظ الرابط'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenPreviewWatch}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>معاينة الصفحة</span>
            </button>
          </div>
        </form>

        {/* Success Share Bar + Promo Copy + QR */}
        {lastSavedLink && (
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-teal-800">
                تم تجهيز رابط المشاركة بنجاح
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPromoTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedPromo ? <Check className="w-3.5 h-3.5" /> : <Megaphone className="w-3.5 h-3.5" />}
                  <span>{copiedPromo ? 'نُسخ قالب الإعلان' : 'نسخ قالب الرسالة الإعلانية'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>رمز QR</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={savedLineShareUrl}
                  className="flex-1 bg-transparent text-xs font-mono text-slate-800 px-2 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLineGenerated}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedLineUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLineUrl ? 'نُسخ للاين' : 'نسخ للاين'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] text-slate-500">
                  للواتساب وتلغرام وفيسبوك وإكس:
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCopyGenerated}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? 'تم النسخ' : 'نسخ الرابط العادي'}</span>
                  </button>
                  <a
                    href={`/v/${lastSavedLink.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 underline"
                  >
                    فتح الرابط
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Preview Simulator Column */}
      <div className="lg:col-span-6">
        <SocialPreviewSimulator
          title={title}
          description={description}
          mediaType={mediaType}
          sourceType={parsed.sourceType}
          thumbnailUrl={absoluteThumbForSimulator}
          resolvedMediaUrl={parsed.resolvedMediaUrl}
          shareUrl={liveShareUrl}
          targetUrl={targetUrl}
          redirectMode={redirectMode}
        />
      </div>

      <QrCodeModal
        isOpen={qrOpen}
        title={lastSavedLink?.title || title}
        shareUrl={savedShareUrl}
        onClose={() => setQrOpen(false)}
      />
    </section>
  );
};
