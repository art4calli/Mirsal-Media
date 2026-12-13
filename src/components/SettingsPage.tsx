import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Globe,
  Languages,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Send,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_TRANSLATIONS, TRANSLATION_CATALOG } from '../lib/i18n';
import { hashAccessCode, normalizeLogoUrl } from '../lib/settingsService';
import {
  AccessControl,
  MediaLink,
  SiteSettings,
  SocialChannels,
} from '../types/mediaLink';

interface SettingsPageProps {
  currentEmail: string;
  siteSettings: SiteSettings;
  accessControl: AccessControl;
  links: MediaLink[];
  onSaveSiteSettings: (next: SiteSettings) => Promise<void>;
  onSaveAccessControl: (next: AccessControl) => Promise<void>;
}

type SettingsSubTab = 'brand' | 'access' | 'channels' | 'analytics' | 'translation';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentEmail,
  siteSettings,
  accessControl,
  links,
  onSaveSiteSettings,
  onSaveAccessControl,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>('brand');

  // Brand & Pixel & Channels state
  const [brandTitle, setBrandTitle] = useState(siteSettings.brandTitle);
  const [brandDescription, setBrandDescription] = useState(siteSettings.brandDescription);
  const [logoUrl, setLogoUrl] = useState(siteSettings.logoUrl);
  const [metaPixelId, setMetaPixelId] = useState(siteSettings.metaPixelId);
  const [tiktokPixelId, setTiktokPixelId] = useState(siteSettings.tiktokPixelId);
  const [channels, setChannels] = useState<SocialChannels>(siteSettings.channels);
  const [translations, setTranslations] = useState(siteSettings.translations);

  // Access control state
  const [operatorName, setOperatorName] = useState(accessControl.operatorName);
  const [newOperatorCode, setNewOperatorCode] = useState('');
  const [requireSecondStep, setRequireSecondStep] = useState(accessControl.requireSecondStep);
  const [allowedEmails, setAllowedEmails] = useState<string[]>(accessControl.allowedEmails);
  const [newEmailInput, setNewEmailInput] = useState('');

  // Status
  const [savingSite, setSavingSite] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);
  const [translatingAll, setTranslatingAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setBrandTitle(siteSettings.brandTitle);
    setBrandDescription(siteSettings.brandDescription);
    setLogoUrl(siteSettings.logoUrl);
    setMetaPixelId(siteSettings.metaPixelId);
    setTiktokPixelId(siteSettings.tiktokPixelId);
    setChannels(siteSettings.channels);
    setTranslations(siteSettings.translations);
  }, [siteSettings]);

  useEffect(() => {
    setOperatorName(accessControl.operatorName);
    setRequireSecondStep(accessControl.requireSecondStep);
    setAllowedEmails(accessControl.allowedEmails);
  }, [accessControl]);

  const analyticsSummary = useMemo(() => {
    let totalViews = 0;
    let totalClicks = 0;
    const sources = { line: 0, whatsapp: 0, telegram: 0, facebook: 0, x: 0, direct: 0 };

    for (const item of links) {
      totalViews += item.viewsCount || 0;
      totalClicks += item.clicksCount || 0;
      sources.line += item.sourceStats?.line || 0;
      sources.whatsapp += item.sourceStats?.whatsapp || 0;
      sources.telegram += item.sourceStats?.telegram || 0;
      sources.facebook += item.sourceStats?.facebook || 0;
      sources.x += item.sourceStats?.x || 0;
      sources.direct += item.sourceStats?.direct || 0;
    }

    const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : '0.0';
    const topLinks = [...links]
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 6);

    return { totalViews, totalClicks, ctr, sources, topLinks };
  }, [links]);

  const handleSaveSite = async () => {
    setSavingSite(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await onSaveSiteSettings({
        brandTitle,
        brandDescription,
        logoUrl,
        metaPixelId,
        tiktokPixelId,
        channels,
        translations,
      });
      setStatusMessage('تم حفظ إعدادات الصفحة بنجاح.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSavingSite(false);
    }
  };

  const handleAddAllowedEmail = () => {
    const email = newEmailInput.trim().toLowerCase();
    if (!email || !email.includes('@')) return;
    if (!allowedEmails.includes(email) && allowedEmails.length < 20) {
      setAllowedEmails((prev) => [...prev, email]);
    }
    setNewEmailInput('');
  };

  const handleRemoveAllowedEmail = (email: string) => {
    if (email.toLowerCase() === currentEmail.trim().toLowerCase()) return;
    setAllowedEmails((prev) => prev.filter((e) => e !== email));
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccess(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const nextHash = newOperatorCode.trim()
        ? await hashAccessCode(newOperatorCode)
        : accessControl.operatorCodeHash;

      if (requireSecondStep && !nextHash) {
        setErrorMessage('يرجى إدخال رقم دخول لتفعيل خطوة التحقق الثانية.');
        setSavingAccess(false);
        return;
      }

      await onSaveAccessControl({
        ownerUid: accessControl.ownerUid,
        allowedEmails,
        operatorName,
        operatorCodeHash: nextHash,
        requireSecondStep,
      });
      setNewOperatorCode('');
      setStatusMessage('تم حفظ إعدادات الدخول والبريد المعتمد بنجاح.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ إعدادات الدخول.');
    } finally {
      setSavingAccess(false);
    }
  };

  const updateTranslationField = (lang: 'ar' | 'en' | 'th', key: string, value: string) => {
    setTranslations((prev) => ({
      ...prev,
      [lang]: {
        ...prev[lang],
        [key]: value,
      },
    }));
  };

  const runAutoTranslate = async (items: Array<{ key: string; ar: string }>) => {
    const resp = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const data = (await resp.json()) as {
      translations?: Array<{ key: string; en: string; th: string }>;
      error?: string;
    };
    if (!resp.ok) {
      throw new Error(data.error || 'تعذر الاتصال بخدمة الترجمة التلقائية.');
    }
    if (!Array.isArray(data.translations)) return;

    setTranslations((prev) => {
      const nextEn = { ...prev.en };
      const nextTh = { ...prev.th };
      for (const row of data.translations || []) {
        if (row.key && row.en) nextEn[row.key] = row.en;
        if (row.key && row.th) nextTh[row.key] = row.th;
      }
      return { ...prev, en: nextEn, th: nextTh };
    });
  };

  const handleTranslateRow = async (key: string) => {
    const arText = (translations.ar[key] || DEFAULT_TRANSLATIONS.ar[key] || '').trim();
    if (!arText) return;
    setTranslatingKey(key);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await runAutoTranslate([{ key, ar: arText }]);
      setStatusMessage('تمت ترجمة النص تلقائياً — اضغط «حفظ الترجمات» لاعتمادها.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر ترجمة النص.');
    } finally {
      setTranslatingKey(null);
    }
  };

  const handleTranslateAll = async () => {
    setTranslatingAll(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const items = TRANSLATION_CATALOG.map((entry) => ({
        key: entry.key,
        ar: (translations.ar[entry.key] || DEFAULT_TRANSLATIONS.ar[entry.key] || '').trim(),
      })).filter((x) => x.ar.length > 0);
      await runAutoTranslate(items);
      setStatusMessage('تمت ترجمة جميع النصوص تلقائياً — اضغط «حفظ الترجمات» للاعتماد.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذرت الترجمة التلقائية.');
    } finally {
      setTranslatingAll(false);
    }
  };

  const previewLogo = normalizeLogoUrl(logoUrl);

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">إعدادات الصفحة والأمان والترجمة</h2>
          <p className="text-xs text-slate-500 mt-1">
            تخصيص الشعار والعنوان، قنوات التواصل السفلية، إحصائيات الحملات، البريد المعتمد، والترجمة بـ 3 لغات
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'brand', label: 'الهوية والشعار' },
              { id: 'access', label: 'الدخول والأمان' },
              { id: 'channels', label: 'قنوات التواصل' },
              { id: 'analytics', label: 'الإحصائيات والبيكسل' },
              { id: 'translation', label: 'ترجمة' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setStatusMessage(null);
                setErrorMessage(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-center gap-2">
          <Check className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
          {errorMessage}
        </div>
      )}

      {/* 1. Brand Identity */}
      {subTab === 'brand' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label htmlFor="brand-title" className="block text-sm font-medium text-slate-800">
                نص العنوان (يظهر بدل كلمة مِرسال)
              </label>
              <input
                id="brand-title"
                type="text"
                maxLength={80}
                value={brandTitle}
                onChange={(e) => setBrandTitle(e.target.value)}
                placeholder="مِرسال"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="logo-url" className="block text-sm font-medium text-slate-800">
                رابط صورة الشعار (اختياري — رابط مباشر أو Drive)
              </label>
              <input
                id="logo-url"
                type="url"
                dir="ltr"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="brand-desc" className="block text-sm font-medium text-slate-800">
              نص الوصف (اختياري — اتركه فارغاً لإخفائه)
            </label>
            <textarea
              id="brand-desc"
              rows={2}
              maxLength={300}
              value={brandDescription}
              onChange={(e) => setBrandDescription(e.target.value)}
              placeholder="نبذة مختصرة تظهر أسفل العنوان والشعار..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          {/* Preview strip */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-3.5">
            {previewLogo ? (
              <img
                src={previewLogo}
                alt={brandTitle}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-base shrink-0">
                {(brandTitle || 'م').slice(0, 1)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base font-bold text-slate-900 truncate">{brandTitle || 'مِرسال'}</p>
              {brandDescription.trim() && (
                <p className="text-xs text-slate-600 line-clamp-1">{brandDescription}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={savingSite}
            onClick={handleSaveSite}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {savingSite ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>حفظ الهوية والشعار</span>
          </button>
        </div>
      )}

      {/* 2. Access Control */}
      {subTab === 'access' && (
        <form
          onSubmit={handleSaveAccess}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 max-w-3xl"
        >
          <div className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
            <Shield className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              الحماية تعمل على مرحلتين: المرحلة الأولى عبر البريد المعتمد في Google Firebase، والمرحلة الثانية عبر الاسم ورقم الدخول. في الشريط العلوي يظهر الاسم فقط بدون الرقم.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="op-name" className="block text-sm font-medium text-slate-800">
                اسم الدخول (يظهر في الشريط العلوي بدون الرقم)
              </label>
              <input
                id="op-name"
                type="text"
                maxLength={60}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="op-code" className="block text-sm font-medium text-slate-800">
                رقم الدخول {accessControl.operatorCodeHash ? '(محفوظ — أدخل رقماً جديداً للتغيير)' : '(جديد)'}
              </label>
              <input
                id="op-code"
                type="password"
                dir="ltr"
                maxLength={32}
                value={newOperatorCode}
                onChange={(e) => setNewOperatorCode(e.target.value)}
                placeholder={accessControl.operatorCodeHash ? '••••••••' : 'مثال: 1234'}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={requireSecondStep}
              onChange={(e) => setRequireSecondStep(e.target.checked)}
              className="w-4 h-4 accent-teal-700"
            />
            <span>تفعيل طلب الاسم ورقم الدخول كخطوة ثانية بعد تسجيل الدخول بالإيميل</span>
          </label>

          {/* Allowed Emails */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <label className="block text-sm font-medium text-slate-800">
              قائمة البريد المعتمد للإدارة ({allowedEmails.length}/20)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                dir="ltr"
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
                placeholder="partner@gmail.com"
                className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
              />
              <button
                type="button"
                onClick={handleAddAllowedEmail}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة بريد</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {allowedEmails.map((em) => {
                const isSelf = em.toLowerCase() === currentEmail.trim().toLowerCase();
                return (
                  <div
                    key={em}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-slate-800 truncate" dir="ltr">
                        {em}
                      </span>
                      {isSelf && <span className="text-teal-700 font-medium">· حسابك الحالي</span>}
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAllowedEmail(em)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingAccess}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {savingAccess ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>حفظ إعدادات الدخول</span>
          </button>
        </form>
      )}

      {/* 3. Social Contact Channels */}
      {subTab === 'channels' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <p className="text-xs text-slate-600 leading-relaxed">
            أدخل الروابط المباشرة لقنوات التواصل الخاصة بك (اترك الحقل فارغاً لإخفائه). ستظهر هذه القنوات في الشريط السفلي لصفحة الرابط كأيقونات أنيقة بدون نص.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                {
                  key: 'whatsapp',
                  label: 'واتساب (WhatsApp)',
                  placeholder: 'https://wa.me/966500000000 أو الرقم',
                  icon: MessageCircle,
                },
                {
                  key: 'line',
                  label: 'لاين (LINE)',
                  placeholder: 'https://line.me/ti/p/~yourid',
                  icon: MessageCircle,
                },
                {
                  key: 'telegram',
                  label: 'تيليغرام (Telegram)',
                  placeholder: 'https://t.me/username',
                  icon: Send,
                },
                {
                  key: 'instagram',
                  label: 'إنستغرام (Instagram)',
                  placeholder: 'https://instagram.com/username',
                  icon: Globe,
                },
                {
                  key: 'tiktok',
                  label: 'تيك توك (TikTok)',
                  placeholder: 'https://tiktok.com/@username',
                  icon: Globe,
                },
                {
                  key: 'facebook',
                  label: 'فيسبوك (Facebook)',
                  placeholder: 'https://facebook.com/page',
                  icon: Globe,
                },
                {
                  key: 'phone',
                  label: 'اتصال هاتفي',
                  placeholder: '+966500000000',
                  icon: Phone,
                },
                {
                  key: 'website',
                  label: 'الموقع الإلكتروني',
                  placeholder: 'https://your-website.com',
                  icon: Globe,
                },
              ] as const
            ).map(({ key, label, placeholder, icon: Icon }) => (
              <div key={key} className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                  <Icon className="w-3.5 h-3.5 text-teal-700" />
                  <span>{label}</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={channels[key]}
                  onChange={(e) =>
                    setChannels((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  placeholder={placeholder}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={savingSite}
            onClick={handleSaveSite}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {savingSite ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>حفظ قنوات التواصل</span>
          </button>
        </div>
      )}

      {/* 4. Analytics & Pixels */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500">إجمالي المشاهدات</span>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {analyticsSummary.totalViews.toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500">نقرات الأزرار والتواصل</span>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {analyticsSummary.totalClicks.toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500">معدل التفاعل</span>
              <p className="text-2xl font-bold text-teal-700 tabular-nums">
                {analyticsSummary.ctr}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500">عدد الروابط</span>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{links.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Source Breakdown */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">توزيع الزيارات حسب المصدر</h3>
              </div>

              <div className="space-y-3">
                {(
                  [
                    { key: 'line', label: 'لاين (LINE)' },
                    { key: 'whatsapp', label: 'واتساب (WhatsApp)' },
                    { key: 'telegram', label: 'تيليغرام (Telegram)' },
                    { key: 'facebook', label: 'فيسبوك (Facebook)' },
                    { key: 'x', label: 'إكس (X / Twitter)' },
                    { key: 'direct', label: 'زيارة مباشرة / أخرى' },
                  ] as const
                ).map(({ key, label }) => {
                  const count = analyticsSummary.sources[key];
                  const pct =
                    analyticsSummary.totalViews > 0
                      ? Math.round((count / analyticsSummary.totalViews) * 100)
                      : 0;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700">{label}</span>
                        <span className="font-mono text-slate-900 tabular-nums">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-700 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Meta & TikTok Pixel Configuration */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                ربط بيكسل الإعلانات (Meta & TikTok Pixel)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                عند إدخال أرقام البيكسل هنا، يتم إرسال حدث المشاهدة (<span className="font-mono">PageView / ViewContent</span>) وحدث التفاعل (<span className="font-mono">Contact</span>) تلقائياً عند فتح صفحة أي رابط لإعادة استهداف المهتمين في حملاتك الممولة.
              </p>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-800">
                    Meta Pixel ID (فيسبوك وإنستغرام — أرقام فقط)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={32}
                    value={metaPixelId}
                    onChange={(e) => setMetaPixelId(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="123456789012345"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-800">
                    TikTok Pixel ID (تيك توك)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={64}
                    value={tiktokPixelId}
                    onChange={(e) =>
                      setTiktokPixelId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                    }
                    placeholder="C9ABCDEFGH123456"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={savingSite}
                onClick={handleSaveSite}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {savingSite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ إعدادات البيكسل</span>
              </button>
            </div>
          </div>

          {/* Top Links Table */}
          {analyticsSummary.topLinks.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">أكثر الروابط تفاعلاً</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-right py-2.5 px-4 font-medium">العنوان</th>
                      <th className="text-left py-2.5 px-4 font-medium">المشاهدات</th>
                      <th className="text-left py-2.5 px-4 font-medium">النقرات</th>
                      <th className="text-left py-2.5 px-4 font-medium">لاين</th>
                      <th className="text-left py-2.5 px-4 font-medium">واتساب</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analyticsSummary.topLinks.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-900 max-w-xs truncate">
                          {item.title}
                        </td>
                        <td className="py-2.5 px-4 text-left font-mono tabular-nums">
                          {item.viewsCount || 0}
                        </td>
                        <td className="py-2.5 px-4 text-left font-mono tabular-nums">
                          {item.clicksCount || 0}
                        </td>
                        <td className="py-2.5 px-4 text-left font-mono tabular-nums">
                          {item.sourceStats?.line || 0}
                        </td>
                        <td className="py-2.5 px-4 text-left font-mono tabular-nums">
                          {item.sourceStats?.whatsapp || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Translations Tab */}
      {subTab === 'translation' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  محرر الترجمة (العربية · الإنجليزية · التايلاندية)
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                يمكنك تعديل النصوص العربية والإنجليزية والتايلاندية يدوياً أو استخدام الترجمة التلقائية لكل نص أو للكل دفعة واحدة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={translatingAll}
                onClick={handleTranslateAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {translatingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>ترجمة الكل تلقائياً</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setTranslations({
                    ar: { ...DEFAULT_TRANSLATIONS.ar },
                    en: { ...DEFAULT_TRANSLATIONS.en },
                    th: { ...DEFAULT_TRANSLATIONS.th },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الافتراضي</span>
              </button>

              <button
                type="button"
                disabled={savingSite}
                onClick={handleSaveSite}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {savingSite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ الترجمات</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {TRANSLATION_CATALOG.map((entry) => (
              <div
                key={entry.key}
                className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end"
              >
                <div className="lg:col-span-3 space-y-1">
                  <span className="block text-[11px] text-slate-500">{entry.labelAr}</span>
                  <input
                    type="text"
                    dir="rtl"
                    value={translations.ar[entry.key] ?? DEFAULT_TRANSLATIONS.ar[entry.key]}
                    onChange={(e) => updateTranslationField('ar', entry.key, e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="lg:col-span-4 space-y-1">
                  <span className="block text-[11px] text-slate-500">English</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={translations.en[entry.key] ?? DEFAULT_TRANSLATIONS.en[entry.key]}
                    onChange={(e) => updateTranslationField('en', entry.key, e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="lg:col-span-4 space-y-1">
                  <span className="block text-[11px] text-slate-500">ไทย (Thai)</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={translations.th[entry.key] ?? DEFAULT_TRANSLATIONS.th[entry.key]}
                    onChange={(e) => updateTranslationField('th', entry.key, e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="lg:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={translatingKey === entry.key || translatingAll}
                    onClick={() => handleTranslateRow(entry.key)}
                    title="ترجمة هذا النص تلقائياً"
                    className="w-full lg:w-auto inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-medium bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {translatingKey === entry.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span className="lg:hidden">ترجمة تلقائية</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
