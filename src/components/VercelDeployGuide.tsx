import React from 'react';

export const VercelDeployGuide: React.FC = () => {
  return (
    <section
      id="deploy-guide"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
    >
      <div className="space-y-1.5">
        <h2 className="text-xl font-bold text-slate-900">
          دليل النشر المجاني على GitHub و Vercel للاختبار الحقيقي
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
          تم تضمين إعدادات <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">vercel.json</code> ودوال السيرفر داخل المشروع لتتمكن من اختباره مباشرة مع بوتات واتساب وتلغرام ولاين عبر رابط عام مجاني.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">01. رفع الكود إلى GitHub</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            أنشئ مستودعاً جديداً على <span className="font-mono">github.com</span> وارفع ملفات المشروع كاملة بما فيها مجلد <span className="font-mono">api/</span> وملف <span className="font-mono">vercel.json</span>.
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">02. النشر عبر Vercel وإضافة النطاق</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            اربط المستودع في <span className="font-mono">vercel.com</span> واضغط Deploy. بعدها أضف نطاق <span className="font-mono">your-app.vercel.app</span> إلى قائمة Authorized Domains في إعدادات Firebase Auth لتعمل ميزة تسجيل الدخول.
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
