import { MediaLink, SiteTranslations, SupportedLocale } from '../types/mediaLink';

export interface TranslationCatalogEntry {
  key: string;
  group: 'navigation' | 'auth' | 'studio' | 'watch';
  labelAr: string;
}

export const TRANSLATION_CATALOG: TranslationCatalogEntry[] = [
  { key: 'navCreate', group: 'navigation', labelAr: 'تبويب إنشاء رابط' },
  { key: 'navLibrary', group: 'navigation', labelAr: 'تبويب المكتبة' },
  { key: 'navSettings', group: 'navigation', labelAr: 'تبويب الإعدادات' },
  { key: 'navGuide', group: 'navigation', labelAr: 'تبويب الدليل' },
  { key: 'signInTitle', group: 'auth', labelAr: 'عنوان نافذة تسجيل الدخول' },
  { key: 'signInDesc', group: 'auth', labelAr: 'وصف نافذة تسجيل الدخول' },
  { key: 'signInGoogleBtn', group: 'auth', labelAr: 'زر الدخول بحساب Google' },
  { key: 'secondStepTitle', group: 'auth', labelAr: 'عنوان خطوة التأكيد بالاسم والرقم' },
  { key: 'secondStepNameLabel', group: 'auth', labelAr: 'تسمية حقل الاسم' },
  { key: 'secondStepCodeLabel', group: 'auth', labelAr: 'تسمية حقل رقم الدخول' },
  { key: 'secondStepSubmitBtn', group: 'auth', labelAr: 'زر تأكيد الدخول' },
  { key: 'forgotAccessLink', group: 'auth', labelAr: 'زر نسيت الاسم والرقم' },
  { key: 'studioHeading', group: 'studio', labelAr: 'عنوان قسم إنشاء الرابط' },
  { key: 'libraryHeading', group: 'studio', labelAr: 'عنوان قسم المكتبة' },
  { key: 'settingsHeading', group: 'studio', labelAr: 'عنوان قسم الإعدادات' },
  { key: 'guideHeading', group: 'studio', labelAr: 'عنوان قسم الدليل' },
  { key: 'copyPromoBtn', group: 'studio', labelAr: 'زر نسخ قالب الرسالة الإعلانية' },
  { key: 'generateQrBtn', group: 'studio', labelAr: 'زر توليد رمز QR' },
  { key: 'watchOfferEndsIn', group: 'watch', labelAr: 'عبارة ينتهي العرض خلال (صفحة الرابط)' },
  { key: 'watchOfferEnded', group: 'watch', labelAr: 'عنوان انتهاء العرض (صفحة الرابط)' },
  { key: 'watchOfferEndedDesc', group: 'watch', labelAr: 'وصف انتهاء العرض (صفحة الرابط)' },
  { key: 'watchOpenPageBtn', group: 'watch', labelAr: 'زر فتح الصفحة الخارجية' },
  { key: 'watchOpenPdfBtn', group: 'watch', labelAr: 'زر عرض ملف PDF' },
  { key: 'watchAttachmentsTitle', group: 'watch', labelAr: 'عنوان المرفقات الإضافية' },
  { key: 'watchGalleryTitle', group: 'watch', labelAr: 'عنوان معرض الصور المتحرك' },
  { key: 'watchVideoGalleryTitle', group: 'watch', labelAr: 'عنوان معرض الفيديو المتحرك' },
  { key: 'watchShareTitle', group: 'watch', labelAr: 'عنوان قائمة المشاركة' },
  { key: 'watchCopyLink', group: 'watch', labelAr: 'خيار نسخ الرابط داخل المشاركة' },
  { key: 'watchUnavailableTitle', group: 'watch', labelAr: 'رسالة الرابط المخفي أو غير المتاح' },
  { key: 'watchUnavailableDesc', group: 'watch', labelAr: 'تفاصيل الرابط المخفي أو غير المتاح' },
  { key: 'watchInstantRedirecting', group: 'watch', labelAr: 'رسالة التحويل الفوري' },
  { key: 'watchClickToZoom', group: 'watch', labelAr: 'تلميح تكبير الصورة أو الفيديو' },
];

export const DEFAULT_TRANSLATIONS: SiteTranslations = {
  ar: {
    navCreate: 'إنشاء رابط',
    navLibrary: 'مكتبة',
    navSettings: 'إعدادات',
    navGuide: 'دليل',
    signInTitle: 'تسجيل الدخول إلى لوحة التحكم',
    signInDesc: 'سجّل الدخول بالبريد المعتمد لإدارة الروابط الإعلانية وإعدادات الصفحة والإحصائيات.',
    signInGoogleBtn: 'تسجيل الدخول بحساب Google',
    secondStepTitle: 'تأكيد هوية المشرف (الخطوة الثانية)',
    secondStepNameLabel: 'الاسم',
    secondStepCodeLabel: 'رقم الدخول',
    secondStepSubmitBtn: 'دخول للوحة التحكم',
    forgotAccessLink: 'نسيت الاسم أو رقم الدخول؟ إرسال للبريد / إعادة تعيين',
    studioHeading: 'إنشاء رابط إعلاني ذكي',
    libraryHeading: 'مكتبة الروابط والحملات',
    settingsHeading: 'إعدادات الصفحة والأمان والترجمة',
    guideHeading: 'دليل الاستخدام والنشر والربط',
    copyPromoBtn: 'نسخ قالب الرسالة الإعلانية',
    generateQrBtn: 'توليد رمز QR',
    watchOfferEndsIn: 'ينتهي العرض خلال',
    watchOfferEnded: 'انتهى وقت هذا العرض',
    watchOfferEndedDesc: 'يمكنك التواصل معنا مباشرة عبر القنوات بالأسفل للاستفسار عن أحدث العروض.',
    watchOpenPageBtn: 'فتح الصفحة',
    watchOpenPdfBtn: 'عرض ملف PDF',
    watchAttachmentsTitle: 'مرفقات وتفاصيل إضافية',
    watchGalleryTitle: 'معرض الصور',
    watchVideoGalleryTitle: 'معرض الفيديو',
    watchShareTitle: 'مشاركة عبر',
    watchCopyLink: 'نسخ الرابط',
    watchUnavailableTitle: 'هذا المحتوى غير متاح حالياً',
    watchUnavailableDesc: 'قد يكون العرض قد أُخفي مؤقتاً أو انتهى.',
    watchInstantRedirecting: 'جاري تحويلك تلقائياً إلى الرابط المطلوب...',
    watchClickToZoom: 'انقر للتكبير',
  },
  en: {
    navCreate: 'Create Link',
    navLibrary: 'Library',
    navSettings: 'Settings',
    navGuide: 'Guide',
    signInTitle: 'Sign in to Dashboard',
    signInDesc: 'Sign in with an authorized Google account to manage promotional links and settings.',
    signInGoogleBtn: 'Sign in with Google',
    secondStepTitle: 'Operator Verification (Step 2)',
    secondStepNameLabel: 'Name',
    secondStepCodeLabel: 'Access Code',
    secondStepSubmitBtn: 'Unlock Dashboard',
    forgotAccessLink: 'Forgot name or access code? Send to email / Reset',
    studioHeading: 'Create Promotional Link',
    libraryHeading: 'Links & Campaigns Library',
    settingsHeading: 'Page Settings, Security & Translation',
    guideHeading: 'User & Deployment Guide',
    copyPromoBtn: 'Copy Promo Message',
    generateQrBtn: 'Generate QR Code',
    watchOfferEndsIn: 'Offer ends in',
    watchOfferEnded: 'This offer has ended',
    watchOfferEndedDesc: 'Contact us directly via the channels below for our latest offers.',
    watchOpenPageBtn: 'Open Page',
    watchOpenPdfBtn: 'View PDF File',
    watchAttachmentsTitle: 'Additional Media',
    watchGalleryTitle: 'Photo Gallery',
    watchVideoGalleryTitle: 'Video Gallery',
    watchShareTitle: 'Share via',
    watchCopyLink: 'Copy Link',
    watchUnavailableTitle: 'This content is currently unavailable',
    watchUnavailableDesc: 'This offer may have been paused or removed.',
    watchInstantRedirecting: 'Redirecting you to the destination...',
    watchClickToZoom: 'Click to expand',
  },
  th: {
    navCreate: 'สร้างลิงก์',
    navLibrary: 'คลังลิงก์',
    navSettings: 'ตั้งค่า',
    navGuide: 'คู่มือ',
    signInTitle: 'เข้าสู่ระบบจัดการ',
    signInDesc: 'เข้าสู่ระบบด้วยอีเมล Google ที่ได้รับอนุญาตเพื่อจัดการลิงก์โฆษณาและการตั้งค่า',
    signInGoogleBtn: 'เข้าสู่ระบบด้วย Google',
    secondStepTitle: 'ยืนยันตัวตนผู้ดูแล (ขั้นตอนที่ 2)',
    secondStepNameLabel: 'ชื่อ',
    secondStepCodeLabel: 'รหัสเข้าใช้งาน',
    secondStepSubmitBtn: 'เข้าสู่ระบบ',
    forgotAccessLink: 'ลืมชื่อหรือรหัสเข้าใช้งาน? ส่งไปยังอีเมล / ตั้งค่าใหม่',
    studioHeading: 'สร้างลิงก์โปรโมตอัจฉริยะ',
    libraryHeading: 'คลังลิงก์และแคมเปญ',
    settingsHeading: 'ตั้งค่าหน้าเว็บ ความปลอดภัย และคำแปล',
    guideHeading: 'คู่มือการใช้งานและการเผยแพร่',
    copyPromoBtn: 'คัดลอกข้อความโฆษณา',
    generateQrBtn: 'สร้างคิวอาร์โค้ด (QR)',
    watchOfferEndsIn: 'โปรโมชันจะสิ้นสุดใน',
    watchOfferEnded: 'โปรโมชันนี้สิ้นสุดลงแล้ว',
    watchOfferEndedDesc: 'สามารถติดต่อสอบถามโปรโมชันล่าสุดได้ทางช่องทางด้านล่าง',
    watchOpenPageBtn: 'เปิดหน้าเว็บ',
    watchOpenPdfBtn: 'เปิดไฟล์ PDF',
    watchAttachmentsTitle: 'สื่อและรายละเอียดเพิ่มเติม',
    watchGalleryTitle: 'แกลเลอรีรูปภาพ',
    watchVideoGalleryTitle: 'แกลเลอรีวิดีโอ',
    watchShareTitle: 'แชร์ผ่าน',
    watchCopyLink: 'คัดลอกลิงก์',
    watchUnavailableTitle: 'เนื้อหานี้ไม่พร้อมใช้งานในขณะนี้',
    watchUnavailableDesc: 'ข้อเสนอนี้อาจถูกซ่อนชั่วคราวหรือสิ้นสุดแล้ว',
    watchInstantRedirecting: 'กำลังพาคุณไปยังปลายทาง...',
    watchClickToZoom: 'แตะเพื่อขยาย',
  },
};

export function getLocaleMeta(locale: SupportedLocale): {
  dir: 'rtl' | 'ltr';
  lang: string;
  shortLabel: string;
  fullLabel: string;
} {
  if (locale === 'en') {
    return { dir: 'ltr', lang: 'en', shortLabel: 'EN', fullLabel: 'English' };
  }
  if (locale === 'th') {
    return { dir: 'ltr', lang: 'th', shortLabel: 'TH', fullLabel: 'ไทย' };
  }
  return { dir: 'rtl', lang: 'ar', shortLabel: 'AR', fullLabel: 'العربية' };
}

export function tText(
  translations: SiteTranslations | undefined,
  locale: SupportedLocale,
  key: string,
): string {
  const custom = translations?.[locale]?.[key];
  if (typeof custom === 'string' && custom.trim().length > 0) {
    return custom;
  }
  return DEFAULT_TRANSLATIONS[locale]?.[key] || DEFAULT_TRANSLATIONS.ar[key] || key;
}

export function tLinkField(
  item: MediaLink,
  locale: SupportedLocale,
  field: 'title' | 'description',
): string {
  if (locale === 'en' || locale === 'th') {
    const localized = item.translations?.[locale]?.[field];
    if (typeof localized === 'string' && localized.trim().length > 0) {
      return localized.trim();
    }
  }
  return item[field] || '';
}

export function getAdminLocale(): SupportedLocale {
  if (typeof window === 'undefined') return 'ar';
  try {
    const saved =
      window.localStorage.getItem('mirsal_admin_locale') ||
      window.localStorage.getItem('mirsal_locale');
    if (saved === 'en' || saved === 'th' || saved === 'ar') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'ar';
}

export function detectVisitorLocale(): SupportedLocale {
  if (typeof window === 'undefined') return 'ar';

  try {
    const params = new URLSearchParams(window.location.search);
    const queryLang = (params.get('lang') || '').trim().toLowerCase();
    if (queryLang === 'ar' || queryLang === 'en' || queryLang === 'th') {
      return queryLang;
    }
  } catch {
    // Ignore URL errors
  }

  try {
    const savedVisitor = window.localStorage.getItem('mirsal_watch_locale');
    if (savedVisitor === 'ar' || savedVisitor === 'en' || savedVisitor === 'th') {
      return savedVisitor;
    }
  } catch {
    // Ignore storage errors
  }

  try {
    const langs =
      Array.isArray(window.navigator.languages) && window.navigator.languages.length > 0
        ? window.navigator.languages
        : [window.navigator.language];

    for (const rawLang of langs) {
      const code = String(rawLang || '').trim().toLowerCase();
      if (!code) continue;
      if (code.startsWith('th')) return 'th';
      if (code.startsWith('ar')) return 'ar';
      if (code.startsWith('en')) return 'en';
    }

    const primary = String(langs[0] || '').trim().toLowerCase();
    if (primary && !primary.startsWith('ar')) {
      return 'en';
    }
  } catch {
    // Ignore navigator errors
  }

  return 'ar';
}
