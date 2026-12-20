const en = {
  title: 'Support', help: 'Help center', search: 'Search help articles', tickets: 'Your tickets',
  newTicket: 'New ticket', subject: 'Subject', body: 'Describe the issue', category: 'Category',
  attach: 'Attach up to three images', uploading: 'Uploading images…', send: 'Send', reply: 'Reply',
  saved: 'Saved', empty: 'Nothing here yet', more: 'More', back: 'Back to tickets', attachments: 'Images attached',
  order: 'Order ID', appeals: 'Decisions and appeals', appeal: 'Appeal', appealed: 'Appeal received',
  suspendedAppeals: 'Appeal an account suspension', findDecisions: 'Show my decisions',
  openImage: 'Open attached image',
  account: 'You', agent: 'Support', clear: 'Remove images', older: 'Older messages',
  categories: { ACCOUNT: 'Account', SAFETY: 'Safety', TECHNICAL: 'Technical problem', PAYMENT_DISPUTE: 'Payment dispute', OTHER: 'Other' },
  statuses: { OPEN: 'Open', IN_REVIEW: 'In review', WAITING_FOR_USER: 'Waiting for your reply', RESOLVED: 'Resolved' },
  outcomes: {
    DISMISS: 'Dismissed', WARN: 'Warning', REMOVE_CONTENT: 'Content removal', RESTRICT: 'Feature restriction',
    SUSPEND: 'Suspension', REMOVE_ACCOUNT: 'Account removal', ESCALATE: 'Escalated for review',
    OVERTURN: 'Account penalty overturned',
  },
  articles: [
    ['Block an account', 'Open Settings, then Blocked accounts to review or unblock people you blocked.'],
    ['Report content', 'Choose Report on the content and select a category. Use a support ticket if you need to follow up.'],
    ['Dispute a payment', 'Open Orders to find the order ID. Use it in a Payment dispute ticket so support can locate the charge.'],
    ['Appeal a decision', 'Open Decisions and appeals to see decisions about your account and submit an appeal.'],
  ],
};
const ar: typeof en = {
  title: 'الدعم', help: 'مركز المساعدة', search: 'ابحث في مقالات المساعدة', tickets: 'تذاكرك',
  newTicket: 'تذكرة جديدة', subject: 'الموضوع', body: 'اشرح المشكلة', category: 'الفئة',
  attach: 'أرفق لحد ٣ صور', uploading: 'بنرفع الصور…', send: 'إرسال', reply: 'رد',
  saved: 'اتحفظ', empty: 'لسه مفيش حاجة هنا', more: 'المزيد', back: 'رجوع للتذاكر', attachments: 'صور مرفقة',
  order: 'رقم الطلب', appeals: 'القرارات والطعون', appeal: 'قدّم طعن', appealed: 'استلمنا الطعن',
  suspendedAppeals: 'قدّم طعن على إيقاف الحساب', findDecisions: 'اعرض القرارات الخاصة بيا',
  openImage: 'افتح الصورة المرفقة',
  account: 'أنت', agent: 'الدعم', clear: 'شيل الصور', older: 'رسائل أقدم',
  categories: { ACCOUNT: 'الحساب', SAFETY: 'الأمان', TECHNICAL: 'مشكلة تقنية', PAYMENT_DISPUTE: 'اعتراض على دفعة', OTHER: 'سبب تاني' },
  statuses: { OPEN: 'مفتوحة', IN_REVIEW: 'قيد المراجعة', WAITING_FOR_USER: 'مستنيين ردك', RESOLVED: 'اتحلّت' },
  outcomes: {
    DISMISS: 'مرفوض', WARN: 'تحذير', REMOVE_CONTENT: 'حذف محتوى', RESTRICT: 'تقييد ميزة',
    SUSPEND: 'إيقاف الحساب', REMOVE_ACCOUNT: 'إزالة الحساب', ESCALATE: 'اتصعّد للمراجعة',
    OVERTURN: 'تم إلغاء عقوبة الحساب',
  },
  articles: [
    ['حظر حساب', 'افتح الإعدادات وبعدين الحسابات المحظورة عشان تراجع الحسابات أو تفك الحظر.'],
    ['الإبلاغ عن محتوى', 'اختار الإبلاغ من المحتوى وحدد الفئة. لو محتاج تتابع، افتح تذكرة دعم.'],
    ['الاعتراض على دفعة', 'هات رقم الطلب من صفحة الطلبات واستخدمه في تذكرة اعتراض على دفعة.'],
    ['الطعن على قرار', 'افتح القرارات والطعون عشان تشوف قرارات حسابك وتقدّم طعن.'],
  ],
};
export const supportCopy = { 'ar-EG': ar, en };
