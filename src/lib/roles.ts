import type { Capability, PostType, Role } from "./types";

export const ROLE_LABEL: Record<Role | "visitor", string> = {
  visitor: "زائر", student: "طالب", teacher: "معلم", activity_lead: "رائد النشاط", principal: "مدير المدرسة", sysadmin: "مدير النظام",
};
export const STAFF: Role[] = ["teacher", "activity_lead", "principal", "sysadmin"];
export const SUPER: Role[] = ["principal", "sysadmin"];

export const CAP_LABEL: Record<Capability, string> = {
  "post.create": "إنشاء منشورات وإرسالها للمراجعة",
  "post.publish": "النشر المباشر واعتماد منشورات الآخرين",
  "post.manage_all": "تعديل وحذف أي منشور",
  "comment.moderate": "مراجعة التعليقات والبلاغات",
  "competition.manage": "إدارة المسابقات وإعلان الفائزين",
  "achievements.manage": "إدارة لوحة التميز والشارات",
  "categories.manage": "إدارة التصنيفات",
  "users.manage": "إدارة سجل الطلاب وإيقاف الحسابات",
};
export const DEFAULT_PERMISSIONS: Record<string, Capability[]> = {
  student: [],
  teacher: ["post.create"],
  activity_lead: ["post.create", "post.publish", "comment.moderate", "competition.manage", "achievements.manage", "categories.manage"],
};

export const TYPE_LABEL: Record<PostType, string> = {
  news: "خبر", announcement: "إعلان", photo: "صورة", album: "ألبوم", video: "فيديو", article: "مقال",
  discussion: "حوار", achievement: "إنجاز", competition: "مسابقة",
};

export const GRADE_LABEL: Record<string, string> = { "1": "الأول المتوسط", "2": "الثاني المتوسط", "3": "الثالث المتوسط" };
export const classLabel = (grade?: string, section?: string) =>
  grade ? `${GRADE_LABEL[grade] ?? grade}${section ? ` – فصل ${section}` : ""}` : "";
