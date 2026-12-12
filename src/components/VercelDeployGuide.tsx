import React from 'react';
import { ExternalLink } from 'lucide-react';

export const VercelDeployGuide: React.FC = () => {
  return (
    <section
      id="deploy-guide"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-slate-900">
            دليل النشر المجاني على GitHub و Vercel والوصول لـ Firebase
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            لعمل تسجيل الدخول بحساب Google على نطاقك في Vercel، أضف نطاق{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">vercel.app</code>{' '}
            ضمن النطاقات المصرح بها في إعدادات Firebase Authentication.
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">01. رفع الكود إلى GitHub</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            ارفع ملفات المشروع كاملة إلى مستودعك على <span className="font-mono">github.com</span> بما فيها مجلد <span className="font-mono">api/</span> وملف <span className="font-mono">vercel.json</span>.
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">02. التصريح بنطاق Vercel في Firebase</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            افتح زر «إعدادات نطاقات الدخول (Auth)» بالأعلى، واختر <span className="font-mono">Authorized domains</span> ثم أضف رابط موقعك مثل <span className="font-mono">your-app.vercel.app</span>.
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">03. اختبار المعاينة في المحادثات</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            انسخ أي رابط <span className="font-mono">/v/...</span> وأرسله في واتساب أو تلغرام أو لاين. تذكّر ضبط أي ملف Google Drive على «أي شخص لديه الرابط» حتى تظهر الصورة المصغرة تلقائياً.
          </p>
        </div>
      </div>
    </section>
  );
};
