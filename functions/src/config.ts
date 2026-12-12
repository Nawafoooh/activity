// إعدادات مشتركة للدوال. غيّر REGION إن لم تتوفر Cloud Functions في المنطقة المختارة.
// me-central2 = الدمام (يُبقي بيانات الطلاب داخل المملكة، وهو الأنسب لنظام حماية البيانات الشخصية).
export const REGION = "me-central2";
/** مشغلات Firestore يجب أن تكون في منطقة قاعدة البيانات نفسها؛ يضبطها سير النشر تلقائياً في functions/.env. */
export const FIRESTORE_REGION = process.env.FIRESTORE_REGION || REGION;

export const ROLES = ["student", "teacher", "activity_lead", "principal", "sysadmin"] as const;
export type Role = (typeof ROLES)[number];
export const STAFF_ROLES: Role[] = ["teacher", "activity_lead", "principal", "sysadmin"];
export const SUPER_ROLES: Role[] = ["principal", "sysadmin"];

export const CAPABILITIES = [
  "post.create",        // إنشاء منشور وإرساله للمراجعة
  "post.publish",       // النشر المباشر واعتماد منشورات الآخرين
  "post.manage_all",    // تعديل وحذف أي منشور
  "comment.moderate",   // مراجعة التعليقات والبلاغات
  "competition.manage", // إدارة المسابقات وإعلان الفائزين
  "achievements.manage",// لوحة التميز والشارات
  "categories.manage",  // التصنيفات
  "users.manage",       // سجل الطلاب وإيقاف الحسابات
] as const;
export type Capability = (typeof CAPABILITIES)[number];

// القيم الافتراضية — قابلة للتعديل من لوحة الإدارة (school_settings/permissions)
export const DEFAULT_PERMISSIONS: Record<string, Capability[]> = {
  student: [],
  teacher: ["post.create"],
  activity_lead: ["post.create", "post.publish", "comment.moderate", "competition.manage", "achievements.manage", "categories.manage"],
};

export const LIMITS = {
  commentMax: 600,
  commentsPerMinute: 3,
  commentsPerDay: 40,
  reactionsPer10Min: 80,
  reportsPerDay: 10,
  claimAttemptsPerHour: 5,
  entryAnswerMax: 1000,
};
