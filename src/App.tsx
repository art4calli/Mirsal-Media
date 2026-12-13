import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, reauthenticateWithPopup, User } from 'firebase/auth';
import {
  ArrowRight,
  Check,
  Home,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { auth, googleProvider, logOut, signInWithGoogle } from './firebase';
import { detectVisitorLocale, getAdminLocale, getLocaleMeta, tText } from './lib/i18n';
import {
  deleteMediaLink,
  listUserLinks,
  toggleLinkVisibility,
  updateLinkTranslations,
} from './lib/linksService';
import {
  DEFAULT_SITE_SETTINGS,
  getOrBootstrapAccessControl,
  getPublicSiteSettings,
  hashAccessCode,
  saveAccessControl,
  saveSiteSettings,
} from './lib/settingsService';
import {
  AccessControl,
  MediaLink,
  SiteSettings,
  SupportedLocale,
} from './types/mediaLink';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LinkStudio } from './components/LinkStudio';
import { LinksLibrary } from './components/LinksLibrary';
import { SettingsPage } from './components/SettingsPage';
import { VercelDeployGuide } from './components/VercelDeployGuide';
import { WatchPage } from './components/WatchPage';

type DashboardTab = 'home' | 'create' | 'library' | 'settings' | 'guide';

function extractWatchIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/v\/([a-zA-Z0-9_-]{4,64})\/?$/);
  return match?.[1] ?? null;
}

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [accessControl, setAccessControl] = useState<AccessControl | null>(null);
  const [accessChecking, setAccessChecking] = useState(false);
  const [accessDeniedEmail, setAccessDeniedEmail] = useState<string | null>(null);
  const [secondStepVerified, setSecondStepVerified] = useState(false);

  // Step-2 Verification inputs & recovery state
  const [verifyName, setVerifyName] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [reauthResetMode, setReauthResetMode] = useState(false);
  const [resetNewCode, setResetNewCode] = useState('');

  const [locale, setLocale] = useState<SupportedLocale>(getAdminLocale);
  const [watchLocale, setWatchLocale] = useState<SupportedLocale>(detectVisitorLocale);
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');

  const [links, setLinks] = useState<MediaLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);

  const [editingLink, setEditingLink] = useState<MediaLink | null>(null);
  const [activeWatchId, setActiveWatchId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractWatchIdFromPath(window.location.pathname) : null,
  );
  const [previewWatchItem, setPreviewWatchItem] = useState<MediaLink | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleChangeLocale = (next: SupportedLocale) => {
    setLocale(next);
    try {
      window.localStorage.setItem('mirsal_admin_locale', next);
    } catch {
      // Ignore
    }
  };

  const handleChangeWatchLocale = (next: SupportedLocale) => {
    setWatchLocale(next);
    try {
      window.localStorage.setItem('mirsal_watch_locale', next);
    } catch {
      // Ignore
    }
  };

  const tr = (key: string) => tText(siteSettings.translations, locale, key);

  useEffect(() => {
    const activeLoc = activeWatchId ? watchLocale : locale;
    const meta = getLocaleMeta(activeLoc);
    document.documentElement.dir = meta.dir;
    document.documentElement.lang = meta.lang;
  }, [locale, watchLocale, activeWatchId]);

  useEffect(() => {
    getPublicSiteSettings().then((loaded) => {
      setSiteSettings(loaded);
      if (!activeWatchId) {
        document.title = loaded.brandTitle;
      }
    });
  }, [activeWatchId]);

  useEffect(() => {
    const handlePopState = () => {
      setPreviewWatchItem(null);
      setActiveWatchId(extractWatchIdFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshLinks = useCallback(async (uid: string) => {
    setLoadingLinks(true);
    try {
      const items = await listUserLinks(uid);
      setLinks(items);
    } finally {
      setLoadingLinks(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setAccessControl(null);
      setAccessDeniedEmail(null);
      setSecondStepVerified(false);
      setLinks([]);
      return;
    }

    let cancelled = false;
    setAccessChecking(true);
    setAccessDeniedEmail(null);

    getOrBootstrapAccessControl(user)
      .then((res) => {
        if (cancelled) return;
        if (!res.authorized || !res.access) {
          setAccessControl(null);
          setAccessDeniedEmail(user.email || 'Unknown');
          setSecondStepVerified(false);
          setLinks([]);
          return;
        }
        setAccessControl(res.access);

        let unlocked = !res.access.requireSecondStep || !res.access.operatorCodeHash;
        if (!unlocked && typeof window !== 'undefined') {
          try {
            unlocked =
              window.sessionStorage.getItem(`mirsal_pin_ok_${user.uid}`) === '1';
          } catch {
            unlocked = false;
          }
        }
        setSecondStepVerified(unlocked);
        void refreshLinks(user.uid);
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : 'تعذر التحقق من صلاحية الحساب.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setAccessChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, refreshLinks]);

  const formatAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/unauthorized-domain') {
      return `النطاق الحالي (${hostname}) غير مضاف في النطاقات المصرّح بها داخل Firebase. افتح Firebase Authentication → Settings → Authorized domains وأضف: ${hostname}`;
    }
    if (code === 'auth/popup-blocked') {
      return 'تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.';
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'تسجيل الدخول بحساب Google غير مفعّل في Firebase Authentication → Sign-in method.';
    }
    return err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول بحساب Google.';
  };

  const handleSignIn = async (): Promise<{ user: User | null; error: string | null }> => {
    setAuthError(null);
    try {
      const cred = await signInWithGoogle();
      return { user: cred.user, error: null };
    } catch (err) {
      const msg = formatAuthError(err);
      setAuthError(msg);
      return { user: null, error: msg };
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setVerifyName('');
    setVerifyCode('');
    setVerifyError(null);
    if (user) {
      try {
        window.sessionStorage.removeItem(`mirsal_pin_ok_${user.uid}`);
      } catch {
        // Ignore
      }
    }
    await logOut();
    setEditingLink(null);
    setLinks([]);
    setActiveTab('home');
  };

  const handleVerifySecondStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessControl || !user) return;
    setVerifyError(null);

    const enteredName = verifyName.trim().toLowerCase();
    const expectedName = accessControl.operatorName.trim().toLowerCase();
    const enteredHash = await hashAccessCode(verifyCode);

    if (!enteredName || enteredName !== expectedName || enteredHash !== accessControl.operatorCodeHash) {
      setVerifyError('الاسم أو رقم الدخول غير صحيح.');
      return;
    }

    try {
      window.sessionStorage.setItem(`mirsal_pin_ok_${user.uid}`, '1');
    } catch {
      // Ignore
    }
    setSecondStepVerified(true);
    setVerifyCode('');
    setRecoveryNotice(null);
    setReauthResetMode(false);
  };

  const handleForgotAccess = async () => {
    if (!user || !accessControl) return;
    setVerifyError(null);
    setRecoveryNotice(null);
    setRecoveryLoading(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/recover-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = (await resp.json()) as {
        emailSent?: boolean;
        email?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'تعذر تنفيذ طلب الاستعادة.');
      }

      if (data.emailSent) {
        const refreshed = await getOrBootstrapAccessControl(user);
        if (refreshed.authorized && refreshed.access) {
          setAccessControl(refreshed.access);
        }
        setRecoveryNotice(
          `تم إرسال اسم الدخول ورقم دخول مؤقت جديد إلى بريدك الإلكتروني (${data.email || user.email}). راجع البريد ثم أدخلهما للدخول.`,
        );
      } else {
        await reauthenticateWithPopup(user, googleProvider);
        setReauthResetMode(true);
        setRecoveryNotice(
          `تم التحقق من حساب Google بنجاح. اسم الدخول المسجل هو: «${accessControl.operatorName}» — يمكنك الآن تعيين رقم دخول جديد.`,
        );
      }
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'تعذر استعادة بيانات الدخول حالياً.',
      );
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleCompleteRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !accessControl) return;
    const cleanCode = resetNewCode.trim();
    if (cleanCode.length < 3) {
      setVerifyError('يرجى إدخال رقم دخول جديد (3 خانات على الأقل).');
      return;
    }
    setRecoveryLoading(true);
    setVerifyError(null);
    try {
      const newHash = await hashAccessCode(cleanCode);
      const saved = await saveAccessControl(user.email || '', {
        ...accessControl,
        operatorCodeHash: newHash,
        requireSecondStep: true,
      });
      setAccessControl(saved);
      try {
        window.sessionStorage.setItem(`mirsal_pin_ok_${user.uid}`, '1');
      } catch {
        // Ignore
      }
      setResetNewCode('');
      setReauthResetMode(false);
      setRecoveryNotice(null);
      setSecondStepVerified(true);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'تعذر حفظ رقم الدخول الجديد.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const navigateToHome = () => {
    setPreviewWatchItem(null);
    setActiveWatchId(null);
    setActiveTab('home');
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    document.title = siteSettings.brandTitle;
  };

  const navigateToWatch = (item: MediaLink) => {
    setPreviewWatchItem(null);
    setActiveWatchId(item.id);
    window.history.pushState({}, '', `/v/${item.id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Preview mode from Studio
  if (previewWatchItem) {
    return (
      <div className="min-h-screen bg-slate-950">
        <div className="bg-teal-900 text-white px-4 py-2 text-xs flex items-center justify-between">
          <span>وضع معاينة صفحة الرابط</span>
          <button
            type="button"
            onClick={() => setPreviewWatchItem(null)}
            className="inline-flex items-center gap-1 px-3 py-1 bg-slate-950 hover:bg-slate-900 rounded-md font-medium cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للاستوديو</span>
          </button>
        </div>
        <WatchPage
          linkId={previewWatchItem.id}
          previewLink={previewWatchItem}
          siteSettings={siteSettings}
          locale={locale}
          onChangeLocale={handleChangeLocale}
        />
      </div>
    );
  }

  // Public Watch Page (/v/:id) uses auto-detected visitor device language
  if (activeWatchId) {
    return (
      <WatchPage
        linkId={activeWatchId}
        siteSettings={siteSettings}
        locale={watchLocale}
        onChangeLocale={handleChangeWatchLocale}
      />
    );
  }

  const renderBrandAvatar = (sizeClass: string = 'w-9 h-9') =>
    siteSettings.logoUrl ? (
      <img
        src={siteSettings.logoUrl}
        alt={siteSettings.brandTitle}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-lg object-cover border border-slate-200 bg-white shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0`}
      >
        {(siteSettings.brandTitle || 'م').slice(0, 1)}
      </div>
    );

  // Loading auth state
  if (!authReady || (user && accessChecking)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="w-7 h-7 animate-spin text-teal-700" />
          <span className="text-xs font-medium">جاري التحقق من الجلسة...</span>
        </div>
      </div>
    );
  }

  // Stage 1 Login Gate (not signed in, or email not in allowed list)
  if (!user || accessDeniedEmail || !accessControl) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between p-4 sm:p-6">
        <div className="flex justify-end max-w-5xl w-full mx-auto">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {(['ar', 'en', 'th'] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => handleChangeLocale(loc)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  locale === loc
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {getLocaleMeta(loc).shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-2xl p-8 space-y-6 text-center shadow-sm">
          <div className="flex flex-col items-center gap-3">
            {renderBrandAvatar('w-14 h-14')}
            <h1 className="text-2xl font-bold text-slate-900">{siteSettings.brandTitle}</h1>
            {siteSettings.brandDescription && (
              <p className="text-xs text-slate-500 leading-relaxed">
                {siteSettings.brandDescription}
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-2">
            <h2 className="text-base font-semibold text-slate-900">{tr('signInTitle')}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{tr('signInDesc')}</p>
          </div>

          {accessDeniedEmail && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-1.5 text-right"
            >
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>البريد الإلكتروني غير معتمد</span>
              </div>
              <p>
                الحساب (<span className="font-mono">{accessDeniedEmail}</span>) غير مدرج في قائمة البريد المعتمد للإدارة.
              </p>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-2 text-right"
            >
              <p className="leading-relaxed">{authError}</p>
              <a
                href="https://console.firebase.google.com/project/smurfy-study-78spf/authentication/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block underline font-semibold"
              >
                فتح إعدادات النطاقات في Firebase Auth
              </a>
            </div>
          )}

          {user && accessDeniedEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج وتبديل الحساب</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{tr('signInGoogleBtn')}</span>
            </button>
          )}
        </div>

        <div className="text-center text-[11px] text-slate-400">
          {siteSettings.brandTitle}
        </div>
      </div>
    );
  }

  // Stage 2 Verification Gate (Name + Access Code)
  if (!secondStepVerified) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              {renderBrandAvatar('w-10 h-10')}
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900 truncate">
                  {siteSettings.brandTitle}
                </h1>
                <p className="text-[11px] text-slate-500 font-mono truncate" dir="ltr">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="تسجيل الخروج"
              className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Lock className="w-4 h-4 text-teal-700" />
              <span>{tr('secondStepTitle')}</span>
            </div>
          </div>

          <form onSubmit={handleVerifySecondStep} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                {tr('secondStepNameLabel')}
              </label>
              <input
                type="text"
                required
                value={verifyName}
                onChange={(e) => setVerifyName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                {tr('secondStepCodeLabel')}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
              />
            </div>

            {recoveryNotice && (
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-start gap-2 leading-relaxed">
                <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>{recoveryNotice}</span>
              </div>
            )}

            {verifyError && (
              <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                {verifyError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded-xl transition-colors cursor-pointer"
            >
              {tr('secondStepSubmitBtn')}
            </button>
          </form>

          {reauthResetMode ? (
            <form
              onSubmit={handleCompleteRecoveryReset}
              className="border-t border-slate-200 pt-4 space-y-3"
            >
              <div className="text-xs text-slate-700">
                اسم الدخول الحالي:{' '}
                <strong className="text-slate-900">{accessControl.operatorName}</strong>
              </div>
              <input
                type="password"
                dir="ltr"
                required
                minLength={3}
                maxLength={32}
                value={resetNewCode}
                onChange={(e) => setResetNewCode(e.target.value)}
                placeholder="أدخل رقم الدخول الجديد..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 font-mono"
              />
              <button
                type="submit"
                disabled={recoveryLoading}
                className="w-full py-2 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer"
              >
                {recoveryLoading ? 'جاري الحفظ...' : 'حفظ الرقم الجديد والدخول للوحة التحكم'}
              </button>
            </form>
          ) : (
            <div className="border-t border-slate-100 pt-3 text-center">
              <button
                type="button"
                disabled={recoveryLoading}
                onClick={handleForgotAccess}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 underline cursor-pointer disabled:opacity-60"
              >
                {recoveryLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                <span>{tr('forgotAccessLink')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Authenticated Dashboard
  const operatorDisplayName = accessControl.operatorName || user.displayName || 'المشرف';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar: Logo + Title + Home Icon | Tabs (Create, Library, Settings, Guide) | Language + Username (no code) + Logout Icon */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Logo + Title + Home Icon Only */}
          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateToHome();
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              {renderBrandAvatar('w-8 h-8')}
              <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                {siteSettings.brandTitle}
              </span>
            </a>

            <button
              type="button"
              onClick={navigateToHome}
              aria-label="Home"
              title="الرئيسية"
              className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                activeTab === 'home'
                  ? 'text-teal-700 bg-teal-50'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Home className="w-4 h-4" />
            </button>
          </div>

          {/* Zone 2: Main 4 Tabs */}
          <nav className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'create', label: tr('navCreate') },
                { id: 'library', label: tr('navLibrary') },
                { id: 'settings', label: tr('navSettings') },
                { id: 'guide', label: tr('navGuide') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Language Switcher + Username (without number) + Logout Icon Only */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              {(['ar', 'en', 'th'] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => handleChangeLocale(loc)}
                  className={`px-1.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                    locale === loc
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {getLocaleMeta(loc).shortLabel}
                </button>
              ))}
            </div>

            <span className="text-xs font-semibold text-slate-800 max-w-[120px] truncate hidden sm:inline">
              {operatorDisplayName}
            </span>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Logout"
              title="تسجيل الخروج"
              className="p-2 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact Mobile Tabs Row */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto bg-white">
          {(
            [
              { id: 'create', label: tr('navCreate') },
              { id: 'library', label: tr('navLibrary') },
              { id: 'settings', label: tr('navSettings') },
              { id: 'guide', label: tr('navGuide') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-8">
        {activeTab === 'home' && (
          <div className="min-h-[60vh] flex items-center justify-center py-6">
            <div className="max-w-xl w-full bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 flex flex-col items-center text-center gap-5 shadow-sm">
              {siteSettings.logoUrl ? (
                <img
                  src={siteSettings.logoUrl}
                  alt={siteSettings.brandTitle}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl object-cover border border-slate-200 bg-white shrink-0"
                />
              ) : (
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-4xl shrink-0">
                  {(siteSettings.brandTitle || 'م').slice(0, 1)}
                </div>
              )}

              <div className="space-y-2.5 max-w-md">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  {siteSettings.brandTitle}
                </h1>
                {siteSettings.brandDescription.trim() && (
                  <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {siteSettings.brandDescription}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'create' && (
          <LinkStudio
            user={user}
            authReady={authReady}
            editingLink={editingLink}
            onCancelEdit={() => setEditingLink(null)}
            onSaved={(saved, isNew) => {
              if (isNew) {
                setLinks((prev) => [saved, ...prev]);
              } else {
                setLinks((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
                setEditingLink(null);
              }
            }}
            onPreviewWatch={(draftLink) => {
              setPreviewWatchItem(draftLink);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRequireSignIn={handleSignIn}
          />
        )}

        {activeTab === 'library' && (
          <LinksLibrary
            user={user}
            links={links}
            loading={loadingLinks}
            onEdit={(item) => {
              setEditingLink(item);
              setActiveTab('create');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToggleHidden={async (item, nextHidden) => {
              await toggleLinkVisibility(item, nextHidden);
              setLinks((prev) =>
                prev.map((x) => (x.id === item.id ? { ...x, isHidden: nextHidden } : x)),
              );
            }}
            onDelete={async (id) => {
              await deleteMediaLink(id);
              setLinks((prev) => prev.filter((item) => item.id !== id));
              if (editingLink?.id === id) {
                setEditingLink(null);
              }
            }}
            onOpenWatch={navigateToWatch}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            currentEmail={user.email || ''}
            siteSettings={siteSettings}
            accessControl={accessControl}
            links={links}
            onSaveSiteSettings={async (next) => {
              const saved = await saveSiteSettings(next);
              setSiteSettings(saved);
              document.title = saved.brandTitle;
            }}
            onSaveAccessControl={async (next) => {
              const saved = await saveAccessControl(user.email || '', next);
              setAccessControl(saved);
            }}
            onSaveLinkTranslations={async (item, nextTitle, nextDesc, nextTr) => {
              const updated = await updateLinkTranslations(item, nextTitle, nextDesc, nextTr);
              setLinks((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            }}
          />
        )}

        {activeTab === 'guide' && <VercelDeployGuide />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
