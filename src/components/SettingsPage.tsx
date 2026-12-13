import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  Languages,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_TRANSLATIONS, TRANSLATION_CATALOG } from '../lib/i18n';
import {
  hashAccessCode,
  mergeGeminiUsage,
  normalizeLogoUrl,
  sanitizeGeminiUsage,
} from '../lib/settingsService';
import {
  AccessControl,
  ChannelIconType,
  ChannelItem,
  GeminiUsageStats,
  LinkTranslations,
  MediaLink,
  SiteSettings,
} from '../types/mediaLink';
import { CHANNEL_ICON_OPTIONS, ChannelBrandIcon } from './BrandIcons';

interface SettingsPageProps {
  currentEmail: string;
  siteSettings: SiteSettings;
  accessControl: AccessControl;
  links: MediaLink[];
  onSaveSiteSettings: (next: SiteSettings) => Promise<void>;
  onSaveAccessControl: (next: AccessControl) => Promise<void>;
  onSaveLinkTranslations: (
    item: MediaLink,
    nextArTitle: string,
    nextArDescription: string,
    nextTranslations: LinkTranslations,
  ) => Promise<void>;
}

type SettingsSubTab = 'brand' | 'access' | 'channels' | 'analytics' | 'translation';
type TranslationSubTab = 'static' | 'dynamic';

interface DynamicDraftEntry {
  arTitle: string;
  arDesc: string;
  enTitle: string;
  enDesc: string;
  thTitle: string;
  thDesc: string;
  dirty: boolean;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentEmail,
  siteSettings,
  accessControl,
  links,
  onSaveSiteSettings,
  onSaveAccessControl,
  onSaveLinkTranslations,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>('brand');
  const [translationSubTab, setTranslationSubTab] = useState<TranslationSubTab>('static');

  // Brand & Pixel & Channels state
  const [brandTitle, setBrandTitle] = useState(siteSettings.brandTitle);
  const [brandDescription, setBrandDescription] = useState(siteSettings.brandDescription);
  const [logoUrl, setLogoUrl] = useState(siteSettings.logoUrl);
  const [metaPixelId, setMetaPixelId] = useState(siteSettings.metaPixelId);
  const [tiktokPixelId, setTiktokPixelId] = useState(siteSettings.tiktokPixelId);
  const [channelItems, setChannelItems] = useState<ChannelItem[]>(siteSettings.channelItems);
  const [translations, setTranslations] = useState(siteSettings.translations);

  // Dynamic link translations state (keyed by link.id)
  const [dynamicDrafts, setDynamicDrafts] = useState<Record<string, DynamicDraftEntry>>({});
  const [translatingLinkId, setTranslatingLinkId] = useState<string | null>(null);
  const [translatingAllDynamic, setTranslatingAllDynamic] = useState(false);
  const [savingDynamicId, setSavingDynamicId] = useState<string | null>(null);
  const [savingAllDynamic, setSavingAllDynamic] = useState(false);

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

  // Gemini API server status & persisted free-tier usage tracking
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [geminiUsage, setGeminiUsage] = useState<GeminiUsageStats>(() =>
    sanitizeGeminiUsage(siteSettings.geminiUsage),
  );
  const usageRef = useRef<GeminiUsageStats>(geminiUsage);
  const prevSiteMetaRef = useRef<{
    brandTitle: string;
    brandDescription: string;
    logoUrl: string;
    metaPixelId: string;
    tiktokPixelId: string;
    channelItems: ChannelItem[];
    translations: SiteSettings['translations'];
  } | null>(null);

  useEffect(() => {
    const prev = prevSiteMetaRef.current;
    if (!prev || prev.brandTitle !== siteSettings.brandTitle) {
      setBrandTitle(siteSettings.brandTitle);
    }
    if (!prev || prev.brandDescription !== siteSettings.brandDescription) {
      setBrandDescription(siteSettings.brandDescription);
    }
    if (!prev || prev.logoUrl !== siteSettings.logoUrl) {
      setLogoUrl(siteSettings.logoUrl);
    }
    if (!prev || prev.metaPixelId !== siteSettings.metaPixelId) {
      setMetaPixelId(siteSettings.metaPixelId);
    }
    if (!prev || prev.tiktokPixelId !== siteSettings.tiktokPixelId) {
      setTiktokPixelId(siteSettings.tiktokPixelId);
    }
    if (
      !prev ||
      JSON.stringify(prev.channelItems) !== JSON.stringify(siteSettings.channelItems)
    ) {
      setChannelItems(siteSettings.channelItems);
    }
    if (
      !prev ||
      JSON.stringify(prev.translations) !== JSON.stringify(siteSettings.translations)
    ) {
      setTranslations(siteSettings.translations);
    }
    prevSiteMetaRef.current = {
      brandTitle: siteSettings.brandTitle,
      brandDescription: siteSettings.brandDescription,
      logoUrl: siteSettings.logoUrl,
      metaPixelId: siteSettings.metaPixelId,
      tiktokPixelId: siteSettings.tiktokPixelId,
      channelItems: siteSettings.channelItems,
      translations: siteSettings.translations,
    };

    const normalizedUsage = sanitizeGeminiUsage(siteSettings.geminiUsage);
    setGeminiUsage(normalizedUsage);
    usageRef.current = normalizedUsage;
  }, [siteSettings]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/translate?status=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setGeminiConfigured(data.configured);
        }
      })
      .catch(() => {
        // Ignore status check network hiccup
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setOperatorName(accessControl.operatorName);
    setRequireSecondStep(accessControl.requireSecondStep);
    setAllowedEmails(accessControl.allowedEmails);
  }, [accessControl]);

  // Synchronize newly created/updated links into dynamic translation drafts automatically
  useEffect(() => {
    setDynamicDrafts((prev) => {
      const next: Record<string, DynamicDraftEntry> = {};
      for (const item of links) {
        const existing = prev[item.id];
        if (existing && existing.dirty) {
          next[item.id] = existing;
        } else {
          next[item.id] = {
            arTitle: item.title,
            arDesc: item.description,
            enTitle: item.translations?.en?.title || '',
            enDesc: item.translations?.en?.description || '',
            thTitle: item.translations?.th?.title || '',
            thDesc: item.translations?.th?.description || '',
            dirty: false,
          };
        }
      }
      return next;
    });
  }, [links]);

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
        channels: siteSettings.channels,
        channelItems,
        translations,
        geminiUsage: usageRef.current,
      });
      setStatusMessage('تم حفظ إعدادات الصفحة بنجاح.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSavingSite(false);
    }
  };

  const handleAddChannel = () => {
    if (channelItems.length >= 20) return;
    const uniqueSuffix = Date.now().toString(36).slice(-5);
    setChannelItems((prev) => [
      ...prev,
      {
        id: `ch_${uniqueSuffix}`,
        name: 'YouTube',
        iconType: 'youtube',
        iconUrl: '',
        url: '',
        fallbackUrl: '',
      },
    ]);
  };

  const handleUpdateChannel = (index: number, patch: Partial<ChannelItem>) => {
    setChannelItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const handleRemoveChannel = (index: number) => {
    setChannelItems((prev) => prev.filter((_, idx) => idx !== index));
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

  const callTranslateApi = async (
    items: Array<{ key: string; ar: string }>,
  ): Promise<Array<{ key: string; en: string; th: string }>> => {
    const resp = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const data = (await resp.json()) as {
      translations?: Array<{ key: string; en: string; th: string }>;
      usage?: { totalTokens?: number; promptTokens?: number; outputTokens?: number };
      error?: string;
    };
    if (!resp.ok) {
      if (resp.status === 503) {
        setGeminiConfigured(false);
      }
      throw new Error(data.error || 'تعذر الاتصال بخدمة الترجمة التلقائية.');
    }

    setGeminiConfigured(true);
    const tokensUsed = Number(data.usage?.totalTokens ?? 0);
    const nextUsage = mergeGeminiUsage(usageRef.current, tokensUsed, 1);
    usageRef.current = nextUsage;
    setGeminiUsage(nextUsage);

    try {
      await onSaveSiteSettings({
        ...siteSettings,
        geminiUsage: nextUsage,
      });
    } catch {
      // Usage counter remains updated locally even if background stats save is skipped
    }

    return Array.isArray(data.translations) ? data.translations : [];
  };

  const handleTranslateRow = async (key: string) => {
    const arText = (translations.ar[key] || DEFAULT_TRANSLATIONS.ar[key] || '').trim();
    if (!arText) return;
    setTranslatingKey(key);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const rows = await callTranslateApi([{ key, ar: arText }]);
      setTranslations((prev) => {
        const nextEn = { ...prev.en };
        const nextTh = { ...prev.th };
        for (const row of rows) {
          if (row.key && row.en) nextEn[row.key] = row.en;
          if (row.key && row.th) nextTh[row.key] = row.th;
        }
        return { ...prev, en: nextEn, th: nextTh };
      });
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
      const rows = await callTranslateApi(items);
      setTranslations((prev) => {
        const nextEn = { ...prev.en };
        const nextTh = { ...prev.th };
        for (const row of rows) {
          if (row.key && row.en) nextEn[row.key] = row.en;
          if (row.key && row.th) nextTh[row.key] = row.th;
        }
        return { ...prev, en: nextEn, th: nextTh };
      });
      setStatusMessage('تمت ترجمة جميع النصوص تلقائياً — اضغط «حفظ الترجمات» للاعتماد.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذرت الترجمة التلقائية.');
    } finally {
      setTranslatingAll(false);
    }
  };

  // Dynamic Link Text Translation handlers
  const updateDynamicField = (
    linkId: string,
    field: keyof Omit<DynamicDraftEntry, 'dirty'>,
    value: string,
  ) => {
    setDynamicDrafts((prev) => {
      const current = prev[linkId];
      if (!current) return prev;
      return {
        ...prev,
        [linkId]: {
          ...current,
          [field]: value,
          dirty: true,
        },
      };
    });
  };

  const handleTranslateSingleLink = async (linkId: string) => {
    const draft = dynamicDrafts[linkId];
    if (!draft) return;
    const payload: Array<{ key: string; ar: string }> = [];
    if (draft.arTitle.trim()) payload.push({ key: `${linkId}__title`, ar: draft.arTitle.trim() });
    if (draft.arDesc.trim()) payload.push({ key: `${linkId}__desc`, ar: draft.arDesc.trim() });
    if (payload.length === 0) return;

    setTranslatingLinkId(linkId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const rows = await callTranslateApi(payload);
      setDynamicDrafts((prev) => {
        const cur = prev[linkId];
        if (!cur) return prev;
        let nextEnTitle = cur.enTitle;
        let nextThTitle = cur.thTitle;
        let nextEnDesc = cur.enDesc;
        let nextThDesc = cur.thDesc;

        for (const r of rows) {
          if (r.key === `${linkId}__title`) {
            if (r.en) nextEnTitle = r.en;
            if (r.th) nextThTitle = r.th;
          } else if (r.key === `${linkId}__desc`) {
            if (r.en) nextEnDesc = r.en;
            if (r.th) nextThDesc = r.th;
          }
        }
        return {
          ...prev,
          [linkId]: {
            ...cur,
            enTitle: nextEnTitle,
            enDesc: nextEnDesc,
            thTitle: nextThTitle,
            thDesc: nextThDesc,
            dirty: true,
          },
        };
      });
      setStatusMessage('تمت ترجمة نصوص الرابط تلقائياً — اضغط «حفظ» لتثبيتها.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر ترجمة نصوص الرابط.');
    } finally {
      setTranslatingLinkId(null);
    }
  };

  const handleTranslateAllDynamic = async () => {
    if (links.length === 0) return;
    setTranslatingAllDynamic(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const payload: Array<{ key: string; ar: string }> = [];
      for (const link of links) {
        const d = dynamicDrafts[link.id];
        const title = (d?.arTitle ?? link.title).trim();
        const desc = (d?.arDesc ?? link.description).trim();
        if (title) payload.push({ key: `${link.id}__title`, ar: title });
        if (desc) payload.push({ key: `${link.id}__desc`, ar: desc });
      }

      const allResults: Array<{ key: string; en: string; th: string }> = [];
      for (let i = 0; i < payload.length; i += 50) {
        const chunk = payload.slice(i, i + 50);
        const rows = await callTranslateApi(chunk);
        allResults.push(...rows);
      }

      const resultMap = new Map(allResults.map((r) => [r.key, r]));
      setDynamicDrafts((prev) => {
        const next = { ...prev };
        for (const link of links) {
          const cur = next[link.id];
          if (!cur) continue;
          const tRes = resultMap.get(`${link.id}__title`);
          const dRes = resultMap.get(`${link.id}__desc`);
          next[link.id] = {
            ...cur,
            enTitle: tRes?.en || cur.enTitle,
            thTitle: tRes?.th || cur.thTitle,
            enDesc: dRes?.en || cur.enDesc,
            thDesc: dRes?.th || cur.thDesc,
            dirty: true,
          };
        }
        return next;
      });
      setStatusMessage('تمت ترجمة جميع النصوص المتغيرة تلقائياً — اضغط «حفظ الكل» للاعتماد.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذرت الترجمة التلقائية للنصوص المتغيرة.');
    } finally {
      setTranslatingAllDynamic(false);
    }
  };

  const handleSaveSingleDynamic = async (item: MediaLink) => {
    const draft = dynamicDrafts[item.id];
    if (!draft) return;
    setSavingDynamicId(item.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onSaveLinkTranslations(item, draft.arTitle, draft.arDesc, {
        en: { title: draft.enTitle, description: draft.enDesc },
        th: { title: draft.thTitle, description: draft.thDesc },
      });
      setDynamicDrafts((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id], dirty: false },
      }));
      setStatusMessage(`تم حفظ ترجمة «${draft.arTitle || item.title}» بنجاح.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ ترجمة الرابط.');
    } finally {
      setSavingDynamicId(null);
    }
  };

  const handleSaveAllDynamic = async () => {
    const dirtyLinks = links.filter((item) => dynamicDrafts[item.id]?.dirty);
    if (dirtyLinks.length === 0) {
      setStatusMessage('لا توجد تعديلات جديدة لحفظها.');
      return;
    }
    setSavingAllDynamic(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      for (const item of dirtyLinks) {
        const draft = dynamicDrafts[item.id];
        if (!draft) continue;
        await onSaveLinkTranslations(item, draft.arTitle, draft.arDesc, {
          en: { title: draft.enTitle, description: draft.enDesc },
          th: { title: draft.thTitle, description: draft.thDesc },
        });
      }
      setDynamicDrafts((prev) => {
        const next = { ...prev };
        for (const item of dirtyLinks) {
          if (next[item.id]) next[item.id] = { ...next[item.id], dirty: false };
        }
        return next;
      });
      setStatusMessage(`تم حفظ ترجمات ${dirtyLinks.length} روابط بنجاح.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ جميع الترجمات.');
    } finally {
      setSavingAllDynamic(false);
    }
  };

  const previewLogo = normalizeLogoUrl(logoUrl);
  const FREE_TIER_DAILY_REQUEST_LIMIT = 1500;
  const dailyPct = Math.min(
    100,
    Math.round((geminiUsage.dailyRequests / FREE_TIER_DAILY_REQUEST_LIMIT) * 100),
  );
  const isNearFreeLimit = dailyPct >= 80;

  const renderGeminiUsageCard = () => (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-teal-700 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              استهلاك Gemini API (الحد المجاني)
            </h3>
            <p className="text-[11px] text-slate-500">
              متابعة الطلبات اليومية والرموز المستهلكة للترجمة التلقائية (تاريخ UTC:{' '}
              <span className="font-mono">{geminiUsage.dayKey}</span>)
            </p>
          </div>
        </div>

        <div className="text-xs font-medium shrink-0">
          {geminiConfigured === true ? (
            <span className="text-teal-700">مفتاح الخادم متصل وجاهز للترجمة</span>
          ) : geminiConfigured === false ? (
            <span className="text-amber-700">مفتاح GEMINI_API_KEY غير مضاف في الاستضافة</span>
          ) : (
            <span className="text-slate-500">جاري فحص حالة الخادم...</span>
          )}
        </div>
      </div>

      {geminiConfigured === false && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
          لتفعيل الترجمة التلقائية على Vercel: افتح مشروعك في Vercel ←{' '}
          <span className="font-mono">Settings → Environment Variables</span> وأضف المتغير{' '}
          <span className="font-mono">GEMINI_API_KEY</span> ثم أعد النشر (Redeploy). يمكنك
          دائماً تعديل الترجمات يدوياً بدون المفتاح.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <span className="text-[11px] text-slate-500">طلبات اليوم / الحد اليومي</span>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {geminiUsage.dailyRequests.toLocaleString()} /{' '}
            {FREE_TIER_DAILY_REQUEST_LIMIT.toLocaleString()}
          </p>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <span className="text-[11px] text-slate-500">الرموز اليوم (Tokens)</span>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {geminiUsage.dailyTokens.toLocaleString()}
          </p>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <span className="text-[11px] text-slate-500">إجمالي الطلبات المسجلة</span>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {geminiUsage.totalRequests.toLocaleString()}
          </p>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <span className="text-[11px] text-slate-500">إجمالي الرموز المستهلكة</span>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {geminiUsage.totalTokens.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-600">
          <span>
            نسبة استهلاك الحصة اليومية المجانية ({dailyPct}%)
            {isNearFreeLimit ? ' · اقتربت من الحد اليومي' : ''}
          </span>
          {geminiUsage.lastUsedAt > 0 && (
            <span dir="ltr" className="font-mono text-slate-500">
              آخر ترجمة: {new Date(geminiUsage.lastUsedAt).toLocaleString()}
            </span>
          )}
        </div>
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isNearFreeLimit ? 'bg-amber-600' : 'bg-teal-700'
            }`}
            style={{ width: `${dailyPct}%` }}
          />
        </div>
      </div>
    </div>
  );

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
              الحماية تعمل على مرحلتين: المرحلة الأولى عبر البريد المعتمد في Google Firebase، والمرحلة الثانية عبر الاسم ورقم الدخول. في الشريط العلوي يظهر الاسم فقط بدون الرقم، ويمكنك استعادة الاسم والرقم عبر البريد في حال نسيانهما.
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

      {/* 3. Dynamic Social Contact Channels with True Brand Icons + Custom Icon URL + App Fallback */}
      {subTab === 'channels' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900">
                قنوات التواصل السفلية ({channelItems.length}/20)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                اختر أيقونة المنصة الصحيحة أو ضع رابط صورة أيقونة مخصصة، ثم أدخل رابط القناة. بالنسبة لـ LINE وواتساب وتيليغرام: سيحاول الزر فتح التطبيق مباشرة، وإذا لم يكن التطبيق مثبتاً يفتح الرابط الاحتياطي أو صفحة الشركة.
              </p>
            </div>
            <button
              type="button"
              disabled={channelItems.length >= 20}
              onClick={handleAddChannel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة قناة جديدة (مثل يوتيوب)</span>
            </button>
          </div>

          <div className="space-y-3">
            {channelItems.map((ch, idx) => {
              const preset = CHANNEL_ICON_OPTIONS.find((o) => o.value === ch.iconType);
              return (
                <div
                  key={ch.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0 border border-slate-700">
                        <ChannelBrandIcon
                          iconType={ch.iconType}
                          iconUrl={normalizeLogoUrl(ch.iconUrl)}
                          alt={ch.name}
                          className="w-5 h-5"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={ch.iconType}
                          onChange={(e) => {
                            const nextType = e.target.value as ChannelIconType;
                            const nextOpt = CHANNEL_ICON_OPTIONS.find(
                              (o) => o.value === nextType,
                            );
                            handleUpdateChannel(idx, {
                              iconType: nextType,
                              name: ch.name || nextOpt?.defaultName || '',
                            });
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                        >
                          {CHANNEL_ICON_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          maxLength={50}
                          value={ch.name}
                          onChange={(e) => handleUpdateChannel(idx, { name: e.target.value })}
                          placeholder="اسم القناة (مثل LINE أو YouTube)"
                          className="w-40 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveChannel(idx)}
                      title="حذف القناة"
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-slate-600">
                        الرابط المباشر (أو معرف لاين / رقم واتساب)
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={ch.url}
                        onChange={(e) => handleUpdateChannel(idx, { url: e.target.value })}
                        placeholder={preset?.placeholder || 'https://...'}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[11px] text-slate-600">
                        رابط أيقونة مخصصة (اختياري — PNG/SVG أو Drive)
                      </span>
                      <input
                        type="url"
                        dir="ltr"
                        value={ch.iconUrl}
                        onChange={(e) => handleUpdateChannel(idx, { iconUrl: e.target.value })}
                        placeholder="اتركه فارغاً لاستخدام أيقونة المنصة"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[11px] text-slate-600">
                        صفحة الويب الاحتياطية للشركة (عند عدم توفر التطبيق)
                      </span>
                      <input
                        type="url"
                        dir="ltr"
                        value={ch.fallbackUrl}
                        onChange={(e) =>
                          handleUpdateChannel(idx, { fallbackUrl: e.target.value })
                        }
                        placeholder="https://your-company.com"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 font-mono"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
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

          {renderGeminiUsageCard()}
        </div>
      )}

      {/* 5. Translations Tab (Static System Texts + Dynamic Link Texts) */}
      {subTab === 'translation' && (
        <div className="space-y-4">
          {renderGeminiUsageCard()}

          {/* Sub-Tabs inside Translation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTranslationSubTab('static')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  translationSubTab === 'static'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                نصوص النظام الثابتة ({TRANSLATION_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() => setTranslationSubTab('dynamic')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  translationSubTab === 'dynamic'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                نصوص متغيرة — الروابط والعروض ({links.length})
              </button>
            </div>
          </div>

          {translationSubTab === 'static' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Languages className="w-4 h-4 text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      محرر نصوص النظام الثابتة (العربية · الإنجليزية · التايلاندية)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    تعديل نصوص الواجهة والأزرار وصفحة الرابط أو استخدام الترجمة التلقائية لكل نص أو للكل دفعة واحدة.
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
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Languages className="w-4 h-4 text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      نصوص متغيرة (عناوين وأوصاف الروابط من إنشاء رابط)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    أي موضوع أو وصف جديد تضيفه في تبويب «إنشاء رابط» يظهر هنا مباشرة لتتمكن من ترجمته تلقائياً أو يدوياً للإنجليزية والتايلاندية.
                  </p>
                </div>

                {links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={translatingAllDynamic}
                      onClick={handleTranslateAllDynamic}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {translatingAllDynamic ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>ترجمة كل الروابط تلقائياً</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingAllDynamic}
                      onClick={handleSaveAllDynamic}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {savingAllDynamic ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>حفظ الكل</span>
                    </button>
                  </div>
                )}
              </div>

              {links.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  لا توجد روابط مضافة بعد. أنشئ أول رابط في تبويب «إنشاء رابط» وسيظهر نصه هنا تلقائياً.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {links.map((item) => {
                    const draft = dynamicDrafts[item.id] || {
                      arTitle: item.title,
                      arDesc: item.description,
                      enTitle: item.translations?.en?.title || '',
                      enDesc: item.translations?.en?.description || '',
                      thTitle: item.translations?.th?.title || '',
                      thDesc: item.translations?.th?.description || '',
                      dirty: false,
                    };
                    const isTranslating = translatingLinkId === item.id || translatingAllDynamic;
                    const isSaving = savingDynamicId === item.id || savingAllDynamic;

                    return (
                      <div key={item.id} className="p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-slate-500 font-mono">
                            /v/{item.id}
                            {draft.dirty && (
                              <span className="mr-2 font-sans text-amber-700 font-medium">
                                · غير محفوظ
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isTranslating}
                              onClick={() => handleTranslateSingleLink(item.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {translatingLinkId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5" />
                              )}
                              <span>ترجمة تلقائية</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleSaveSingleDynamic(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {savingDynamicId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Save className="w-3.5 h-3.5" />
                              )}
                              <span>حفظ</span>
                            </button>
                          </div>
                        </div>

                        {/* Title 3 languages */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">
                              الموضوع — العربية (الأساسي)
                            </span>
                            <input
                              type="text"
                              dir="rtl"
                              maxLength={140}
                              value={draft.arTitle}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'arTitle', e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">Title (English)</span>
                            <input
                              type="text"
                              dir="ltr"
                              maxLength={140}
                              value={draft.enTitle}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'enTitle', e.target.value)
                              }
                              placeholder="English title..."
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">
                              หัวข้อ (ไทย / Thai)
                            </span>
                            <input
                              type="text"
                              dir="ltr"
                              maxLength={140}
                              value={draft.thTitle}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'thTitle', e.target.value)
                              }
                              placeholder="ชื่อหัวข้อภาษาไทย..."
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        </div>

                        {/* Description 3 languages */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">
                              الوصف — العربية (الأساسي)
                            </span>
                            <textarea
                              rows={2}
                              dir="rtl"
                              maxLength={500}
                              value={draft.arDesc}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'arDesc', e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">
                              Description (English)
                            </span>
                            <textarea
                              rows={2}
                              dir="ltr"
                              maxLength={500}
                              value={draft.enDesc}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'enDesc', e.target.value)
                              }
                              placeholder="English description..."
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="block text-[11px] text-slate-500">
                              คำอธิบาย (ไทย / Thai)
                            </span>
                            <textarea
                              rows={2}
                              dir="ltr"
                              maxLength={500}
                              value={draft.thDesc}
                              onChange={(e) =>
                                updateDynamicField(item.id, 'thDesc', e.target.value)
                              }
                              placeholder="คำอธิบายภาษาไทย..."
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
