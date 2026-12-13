import React from 'react';
import { ExternalLink, ShieldAlert } from 'lucide-react';

export const VercelDeployGuide: React.FC = () => {
  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'your-app.vercel.app';

  return (
    <section id="deploy-guide" className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-slate-900">
              دليل الاستخدام والنشر وحل مشكلات تسجيل الدخول
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              مرجع سريع لحل مشكلة النطاق عند تسجيل الدخول بحساب Google، وضبط ملفات Google Drive، وتشغيل النسخة الاحتياطية المجانية على Cloudflare Pages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="https://console.firebase.google.com/project/smurfy-study-78spf/authentication/settings"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>إعدادات نطاقات الدخول (Auth)</span>
            </a>
            <a
              href="https://console.firebase.google.com/project/smurfy-study-78spf/firestore/databases/ai-studio-884f78f7-fdd5-4112-852d-baab4e333353/data"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح قاعدة بيانات Firestore</span>
            </a>
          </div>
        </div>

        {/* Essential Auth / Domain Onboarding Guide */}
        <div className="p-4 sm:p-5 bg-amber-50 border border-amber-200 rounded-xl space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>حل مشكلة توقف تسجيل الدخول بحساب Google على نطاق جديد (مهم جداً)</span>
          </div>
          <p className="text-xs text-amber-900 leading-relaxed">
            عند نشر المشروع على Vercel أو Cloudflare لأول مرة أو تغيير رابط الموقع، يمنع Firebase نافذة الدخول برسالة{' '}
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">auth/unauthorized-domain</code>{' '}
            إذا لم يكن النطاق مضافاً. لتجاوز المشكلة خلال ثوانٍ:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-xs text-amber-950 leading-relaxed">
            <li>اضغط على زر «إعدادات نطاقات الدخول (Auth)» بالأعلى.</li>
            <li>
              اختر <span className="font-mono font-semibold">Authorized domains</span> ثم اضغط{' '}
              <span className="font-mono font-semibold">Add domain</span>.
            </li>
            <li>
              أضف النطاق الحالي:{' '}
              <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-200">
                {currentHost}
              </code>{' '}
              (أو رابط موقعك على Vercel / Cloudflare مثل <span className="font-mono">*.pages.dev</span>).
            </li>
          </ol>
        </div>

        {/* Core Guides */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              01. مشاركة ملفات Google Drive ويوتيوب وPDF
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              لأي فيديو أو صورة من Google Drive، اضبط المشاركة على «أي شخص لديه الرابط (Anyone with the link)». روابط يوتيوب تُستخرج صورتها تلقائياً، وروابط ملفات PDF تتحول إلى زر عرض/تحميل واضح في صفحة الرابط.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              02. مشاركة روابط لاين (LINE) دون مشاكل المتصفح الداخلي
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              استخدم زر «نسخ للاين» أو شارك مباشرة في لاين؛ يضيف النظام تلقائياً الوسم{' '}
              <code className="font-mono bg-slate-100 px-1 rounded">?openExternalBrowser=1</code>{' '}
              ليفتح الفيديو في المتصفح الخارجي (Chrome / Safari) وتعمل فيديوهات Drive بسلاسة.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              03. النسخة الاحتياطية على Cloudflare Pages (100 ألف طلب يومياً)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              المشروع جاهز بملفات التوافق داخل مجلد <span className="font-mono">functions/</span> دون أي تعارض مع Vercel. إذا أردت تشغيل نسخة احتياطية على Cloudflare Pages، اربط مستودع GitHub واختر أمر البناء{' '}
              <span className="font-mono">npm run build</span> ومجلد الإخراج <span className="font-mono">dist</span>، ثم أضف النطاق في Firebase Auth.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              04. تفعيل الترجمة التلقائية والبيكسل على Vercel
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              لتعمل أزرار «الترجمة التلقائية» على الاستضافة الخارجية، أضف متغير البيئة{' '}
              <span className="font-mono">GEMINI_API_KEY</span> في إعدادات Vercel أو Cloudflare. كما يمكنك ربط Meta Pixel وTikTok Pixel من تبويب «الإعدادات ← الإحصائيات والبيكسل».
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
