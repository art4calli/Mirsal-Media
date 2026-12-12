import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './firebase';
import { deleteMediaLink, listUserLinks } from './lib/linksService';
import { MediaLink } from './types/mediaLink';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LinkStudio } from './components/LinkStudio';
import { LinksLibrary } from './components/LinksLibrary';
import { VercelDeployGuide } from './components/VercelDeployGuide';
import { WatchPage } from './components/WatchPage';

function extractWatchIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/v\/([a-zA-Z0-9_-]{4,64})\/?$/);
  return match?.[1] ?? null;
}

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [links, setLinks] = useState<MediaLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);

  const [editingLink, setEditingLink] = useState<MediaLink | null>(null);
  const [activeWatchId, setActiveWatchId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractWatchIdFromPath(window.location.pathname) : null,
  );
  const [previewWatchItem, setPreviewWatchItem] = useState<MediaLink | null>(null);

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
    if (!authReady || !user?.uid) {
      setLinks([]);
      return;
    }
    void refreshLinks(user.uid);
  }, [authReady, user?.uid, refreshLinks]);

  const [authError, setAuthError] = useState<string | null>(null);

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
      return 'تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.';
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
    await logOut();
    setEditingLink(null);
    setLinks([]);
  };

  const navigateToStudio = () => {
    setPreviewWatchItem(null);
    setActiveWatchId(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    document.title = 'مِرسال — استوديو مشاركة الفيديو والصور عبر روابط ذكية';
  };

  const navigateToWatch = (item: MediaLink) => {
    setPreviewWatchItem(null);
    setActiveWatchId(item.id);
    window.history.pushState({}, '', `/v/${item.id}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (previewWatchItem) {
    return (
      <WatchPage
        linkId={previewWatchItem.id}
        previewLink={previewWatchItem}
        onBackToStudio={navigateToStudio}
      />
    );
  }

  if (activeWatchId) {
    return <WatchPage linkId={activeWatchId} onBackToStudio={navigateToStudio} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToStudio();
            }}
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            مِرسال
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#studio"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              الاستوديو
            </a>
            <a
              href="#library"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              مكتبة الروابط
            </a>
            <a
              href="#deploy-guide"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              النشر على Vercel
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="max-w-[140px] truncate">{user.displayName || 'تسجيل الخروج'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-10">
        {authError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800"
          >
            <div className="space-y-1 leading-relaxed">
              <p className="font-semibold">تعذر تسجيل الدخول بحساب Google</p>
              <p>{authError}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://console.firebase.google.com/project/smurfy-study-78spf/authentication/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-medium rounded-lg transition-colors whitespace-nowrap"
              >
                فتح إعدادات Firebase Auth
              </a>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="px-3 py-1.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}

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

        <LinksLibrary
          user={user}
          links={links}
          loading={loadingLinks}
          onEdit={(item) => {
            setEditingLink(item);
            document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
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

        <VercelDeployGuide />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>مِرسال — استوديو مشاركة الفيديو والصور ببطاقات معاينة متوافقة مع Open Graph</span>
          <span>يعمل مع Google Drive والروابط المباشرة</span>
        </div>
      </footer>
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
