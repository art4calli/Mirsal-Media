import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Megaphone,
  Play,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import { buildLineExternalUrl } from '../lib/mediaParser';
import { MediaLink, MediaType } from '../types/mediaLink';
import { QrCodeModal } from './QrCodeModal';

interface LinksLibraryProps {
  user: User | null;
  links: MediaLink[];
  loading: boolean;
  onEdit: (item: MediaLink) => void;
  onToggleHidden: (item: MediaLink, nextHidden: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenWatch: (item: MediaLink) => void;
  onSignIn: () => void;
}

export const LinksLibrary: React.FC<LinksLibraryProps> = ({
  user,
  links,
  loading,
  onEdit,
  onToggleHidden,
  onDelete,
  onOpenWatch,
  onSignIn,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showHidden, setShowHidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | MediaType>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLineId, setCopiedLineId] = useState<string | null>(null);
  const [copiedPromoId, setCopiedPromoId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<MediaLink | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const hiddenCount = useMemo(
    () => links.filter((item) => item.isHidden).length,
    [links],
  );

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return links.filter((item) => {
      if (!showHidden && item.isHidden) return false;
      if (filterType !== 'all' && item.mediaType !== filterType) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [links, showHidden, searchQuery, filterType]);

  const handleCopy = async (id: string) => {
    const shareUrl = `${origin}/v/${id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  };

  const handleCopyLine = async (id: string) => {
    const shareUrl = buildLineExternalUrl(`${origin}/v/${id}?via=line`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLineId(id);
      setTimeout(() => setCopiedLineId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  };

  const handleCopyPromo = async (item: MediaLink) => {
    const lineUrl = buildLineExternalUrl(`${origin}/v/${item.id}?via=line`);
    const lines = [
      item.title,
      item.description ? item.description : null,
      '',
      lineUrl,
    ].filter((l) => l !== null);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedPromoId(item.id);
      setTimeout(() => setCopiedPromoId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  };

  const handleToggleEye = async (item: MediaLink) => {
    setTogglingId(item.id);
    setActionError(null);
    try {
      await onToggleHidden(item, !item.isHidden);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذر تغيير حالة إظهار الرابط. حاول مرة أخرى.',
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setActionError(null);
    try {
      await onDelete(id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذر حذف الرابط. حاول مرة أخرى.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const getTypeLabel = (item: MediaLink) =>
    item.mediaType === 'video'
      ? 'فيديو'
      : item.mediaType === 'gif'
        ? 'GIF'
        : item.mediaType === 'link'
          ? item.redirectMode === 'instant'
            ? 'رابط خارجي (فوري)'
            : 'رابط خارجي (صفحة)'
          : 'صورة';

  const getSourceLabel = (item: MediaLink) =>
    item.sourceType === 'gdrive'
      ? 'Google Drive'
      : item.sourceType === 'youtube'
        ? 'YouTube'
        : 'مباشر';

  return (
    <section id="library" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">مكتبة الروابط والحملات</h2>
          <p className="text-xs text-slate-500 mt-1">
            تحكم في إظهار وإخفاء الروابط، انسخ روابط لاين أو القوالب الإعلانية، أو حمّل رمز QR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان..."
              className="w-48 pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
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
                { value: 'link', label: 'خارجي' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilterType(tab.value)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === tab.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Top Show/Hide Hidden Links Toggle */}
          <button
            type="button"
            onClick={() => setShowHidden((prev) => !prev)}
            title={showHidden ? 'إخفاء الروابط المخفية من القائمة' : 'إظهار الروابط المخفية'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showHidden
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showHidden ? 'إخفاء المخفية' : 'إظهار المخفية'}</span>
            {hiddenCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] opacity-80">
                ({hiddenCount})
              </span>
            )}
          </button>

          {/* List vs Grid View Switcher (Default: List) */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="عرض قائمة"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>قائمة</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="عرض بطاقات"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>بطاقات</span>
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800"
        >
          {actionError}
        </div>
      )}

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Film className="w-9 h-9 text-teal-700 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">سجّل الدخول لعرض وإدارة مكتبة روابطك</p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            تسجيل الدخول
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl p-4 h-20 animate-pulse"
            />
          ))}
        </div>
      ) : filteredLinks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            {links.length === 0
              ? 'لا توجد روابط محفوظة بعد.'
              : !showHidden && hiddenCount > 0 && hiddenCount === links.length
                ? `جميع الروابط (${hiddenCount}) مخفية حالياً من القائمة.`
                : 'لا توجد نتائج تطابق بحثك الحالي.'}
          </p>
          {!showHidden && hiddenCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowHidden(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>إظهار الروابط المخفية ({hiddenCount})</span>
            </button>
          ) : (
            <p className="text-xs text-slate-500">
              انتقل إلى تبويب «إنشاء رابط» لإضافة أول إعلان أو رابط مشاركة.
            </p>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filteredLinks.map((item) => {
            const isExpired = item.expiresAt > 0 && Date.now() > item.expiresAt;
            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  item.isHidden ? 'bg-slate-50/80 opacity-75' : 'hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenWatch(item)}
                    className="w-20 h-14 rounded-lg bg-slate-900 overflow-hidden shrink-0 relative cursor-pointer group"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-teal-400">
                        <Film className="w-5 h-5" />
                      </div>
                    )}
                    {item.isHidden && (
                      <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center text-white">
                        <EyeOff className="w-4 h-4" />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{getTypeLabel(item)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getSourceLabel(item)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.viewsCount || 0} مشاهدة</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.clicksCount || 0} نقرة</span>
                      {item.isHidden && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-medium">مخفي</span>
                        </>
                      )}
                      {isExpired && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-700 font-medium">منتهي</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenWatch(item)}
                      className="text-sm font-semibold text-slate-900 hover:text-teal-700 truncate block text-right cursor-pointer max-w-full"
                    >
                      {item.title}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyLine(item.id)}
                    title="نسخ رابط لاين"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedLineId === item.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedLineId === item.id ? 'نُسخ للاين' : 'لاين'}</span>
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
                    onClick={() => handleCopyPromo(item)}
                    title="نسخ قالب الرسالة الإعلانية"
                    className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                  >
                    {copiedPromoId === item.id ? (
                      <Check className="w-4 h-4 text-teal-700" />
                    ) : (
                      <Megaphone className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setQrTarget(item)}
                    title="رمز QR"
                    className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>

                  {/* Eye Visibility Toggle (Icon Only) */}
                  <button
                    type="button"
                    disabled={togglingId === item.id}
                    onClick={() => handleToggleEye(item)}
                    aria-label={item.isHidden ? 'إظهار الرابط' : 'إخفاء الرابط'}
                    title={item.isHidden ? 'إظهار الرابط' : 'إخفاء الرابط'}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                      item.isHidden
                        ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {item.isHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenWatch(item)}
                    title="فتح الصفحة"
                    className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>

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
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredLinks.map((item) => {
            const isExpired = item.expiresAt > 0 && Date.now() > item.expiresAt;
            return (
              <article
                key={item.id}
                className={`bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between ${
                  item.isHidden ? 'opacity-75' : ''
                }`}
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
                    {item.mediaType === 'video' && !item.isHidden && (
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25">
                          <Play className="w-4 h-4 fill-white mr-0.5" />
                        </div>
                      </div>
                    )}
                    {item.isHidden && (
                      <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center text-white">
                        <EyeOff className="w-6 h-6" />
                      </div>
                    )}
                  </button>

                  <div className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{getTypeLabel(item)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getSourceLabel(item)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.viewsCount || 0} مشاهدة</span>
                      {item.isHidden && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-medium">مخفي</span>
                        </>
                      )}
                      {isExpired && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-700 font-medium">منتهي</span>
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedLineId === item.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedLineId === item.id ? 'نُسخ' : 'لاين'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(item.id)}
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
                      onClick={() => setQrTarget(item)}
                      title="رمز QR"
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={togglingId === item.id}
                      onClick={() => handleToggleEye(item)}
                      aria-label={item.isHidden ? 'إظهار الرابط' : 'إخفاء الرابط'}
                      title={item.isHidden ? 'إظهار الرابط' : 'إخفاء الرابط'}
                      className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                        item.isHidden
                          ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {item.isHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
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

      <QrCodeModal
        isOpen={Boolean(qrTarget)}
        title={qrTarget?.title || ''}
        shareUrl={qrTarget ? `${origin}/v/${qrTarget.id}` : ''}
        onClose={() => setQrTarget(null)}
      />
    </section>
  );
};
