import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { buildLineExternalUrl } from '../lib/mediaParser';
import { MediaLink, MediaType } from '../types/mediaLink';

interface LinksLibraryProps {
  user: User | null;
  links: MediaLink[];
  loading: boolean;
  onEdit: (item: MediaLink) => void;
  onDelete: (id: string) => Promise<void>;
  onOpenWatch: (item: MediaLink) => void;
  onSignIn: () => void;
}

export const LinksLibrary: React.FC<LinksLibraryProps> = ({
  user,
  links,
  loading,
  onEdit,
  onDelete,
  onOpenWatch,
  onSignIn,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | MediaType>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLineId, setCopiedLineId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return links.filter((item) => {
      if (filterType !== 'all' && item.mediaType !== filterType) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [links, searchQuery, filterType]);

  const handleCopy = async (id: string) => {
    const shareUrl = `${origin}/v/${id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyLine = async (id: string) => {
    const shareUrl = buildLineExternalUrl(`${origin}/v/${id}`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLineId(id);
      setTimeout(() => setCopiedLineId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section id="library" className="space-y-6 pt-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">مكتبة المواضيع والروابط</h2>
          <p className="text-xs text-slate-500 mt-1">
            جميع الروابط التي أنشأتها مع إمكانية النسخ أو التعديل أو المعاينة المباشرة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان..."
              className="w-56 pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { value: 'all', label: 'الكل' },
                { value: 'video', label: 'فيديو' },
                { value: 'image', label: 'صورة' },
                { value: 'gif', label: 'GIF' },
                { value: 'link', label: 'رابط خارجي' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilterType(tab.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === tab.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Film className="w-9 h-9 text-teal-700 mx-auto" />
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-semibold text-slate-900">
              سجّل الدخول لحفظ مكتبتك وتوليد روابط دائمة
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              عند تسجيل الدخول بحساب Google، يتم حفظ جميع روابطك ومواضيعك في قاعدة البيانات السحابية المجانية بحيث تعمل فوراً عند إرسالها في المحادثات.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            تسجيل الدخول بحساب Google
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-slate-200" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-3/4 bg-slate-200 rounded" />
                <div className="h-3 w-full bg-slate-100 rounded" />
                <div className="h-8 w-full bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredLinks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">
            {links.length === 0
              ? 'لا توجد روابط محفوظة بعد.'
              : 'لا توجد نتائج تطابق بحثك الحالي.'}
          </p>
          <p className="text-xs text-slate-500">
            استخدم نموذج الاستوديو بالأعلى لإضافة أول رابط فيديو أو صورة.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredLinks.map((item) => {
            const typeText =
              item.mediaType === 'video'
                ? 'فيديو'
                : item.mediaType === 'gif'
                  ? 'GIF'
                  : item.mediaType === 'link'
                    ? item.redirectMode === 'instant'
                      ? 'رابط خارجي (فتح فوري)'
                      : 'رابط خارجي (صفحة)'
                    : 'صورة';
            const sourceText =
              item.sourceType === 'gdrive'
                ? 'Google Drive'
                : item.sourceType === 'youtube'
                  ? 'YouTube'
                  : 'رابط مباشر';
            const dateText = item.createdAt
              ? new Date(item.createdAt).toLocaleDateString('ar-SA')
              : '';
            const extraCount = item.attachments?.length ?? 0;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenWatch(item)}
                    className="relative block w-full aspect-video bg-slate-900 overflow-hidden group cursor-pointer"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-teal-950 flex items-center justify-center text-teal-400">
                        {item.mediaType === 'video' ? (
                          <Film className="w-8 h-8" />
                        ) : item.mediaType === 'link' ? (
                          <ExternalLink className="w-8 h-8" />
                        ) : (
                          <ImageIcon className="w-8 h-8" />
                        )}
                      </div>
                    )}
                    {item.mediaType === 'video' && (
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25">
                          <Play className="w-4 h-4 fill-white mr-0.5" />
                        </div>
                      </div>
                    )}
                  </button>

                  <div className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{typeText}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sourceText}</span>
                      {extraCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{extraCount} مرفقات</span>
                        </>
                      )}
                      {dateText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{dateText}</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 line-clamp-1">
                      {item.title}
                    </h3>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed min-h-[2.25rem]">
                      {item.description || 'بدون وصف إضافي.'}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyLine(item.id)}
                      title="نسخ رابط لاين (يفتح في المتصفح الخارجي)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedLineId === item.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedLineId === item.id ? 'نُسخ للاين' : 'رابط لاين'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(item.id)}
                      title="نسخ الرابط العادي"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === item.id ? 'نُسخ' : 'عادي'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenWatch(item)}
                      title="فتح صفحة المشاهدة"
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      title="تعديل"
                      className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      title="حذف"
                      className="p-1.5 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
