import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { createHash, randomInt } from "node:crypto";
import { Capability, DEFAULT_PERMISSIONS, Role, ROLES, STAFF_ROLES, SUPER_ROLES } from "./config";

initializeApp();
export const db = getFirestore();
export const auth = getAuth();
export { FieldValue, Timestamp };

export interface Actor {
  uid: string;
  role: Role;
  name: string;
  grade?: string;
  section?: string;
  avatar?: string;
}

const ROLE_LABELS: Record<Role, string> = {
  student: "طالب",
  teacher: "معلم",
  activity_lead: "رائد النشاط",
  principal: "مدير المدرسة",
  sysadmin: "مدير النظام",
};
export const roleLabel = (r: Role) => ROLE_LABELS[r];

/** يتحقق من تسجيل الدخول وأن الحساب فعّال، ويعيد بيانات الفاعل من قاعدة البيانات (لا من الواجهة). */
export async function requireMember(req: CallableRequest): Promise<Actor> {
  if (!req.auth) throw new HttpsError("unauthenticated", "سجّل دخولك أولاً.");
  const token = req.auth.token as Record<string, unknown>;
  const role = token.role as Role | undefined;
  if (!role || !ROLES.includes(role)) throw new HttpsError("permission-denied", "حسابك غير مفعّل بعد.");
  if (token.suspended === true) throw new HttpsError("permission-denied", "هذا الحساب موقوف.");
  const snap = await db.doc(`users/${req.auth.uid}`).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "لم يكتمل إعداد حسابك.");
  const u = snap.data()!;
  if (u.status === "suspended") throw new HttpsError("permission-denied", "هذا الحساب موقوف.");
  return { uid: req.auth.uid, role, name: u.displayName, grade: u.grade, section: u.section, avatar: u.avatar };
}

let permCache: { at: number; roles: Record<string, string[]> } | null = null;
export async function rolePermissions(): Promise<Record<string, string[]>> {
  if (permCache && Date.now() - permCache.at < 30_000) return permCache.roles;
  const snap = await db.doc("school_settings/permissions").get();
  const roles = (snap.exists ? snap.data()!.roles : null) ?? DEFAULT_PERMISSIONS;
  permCache = { at: Date.now(), roles };
  return roles;
}

export async function can(actor: Actor, cap: Capability): Promise<boolean> {
  if (SUPER_ROLES.includes(actor.role)) return true;
  if (!STAFF_ROLES.includes(actor.role)) return false;
  const roles = await rolePermissions();
  return (roles[actor.role] ?? []).includes(cap);
}

export async function requireCap(actor: Actor, cap: Capability) {
  if (!(await can(actor, cap))) throw new HttpsError("permission-denied", "لا تملك صلاحية هذا الإجراء.");
}
export const isSuper = (a: Actor) => SUPER_ROLES.includes(a.role);
export const isStaff = (a: Actor) => STAFF_ROLES.includes(a.role);

/** حد معدل بنافذة ثابتة، مخزن في rate_limits (لا يستطيع العميل قراءته أو كتابته). */
export async function rateLimit(key: string, windowSec: number, max: number, message = "تمهّل شوي، حاول بعد قليل.") {
  const ref = db.doc(`rate_limits/${key.replace(/\//g, "_")}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const d = snap.data();
    if (!d || now - d.windowStart > windowSec * 1000) {
      tx.set(ref, { windowStart: now, count: 1, expireAt: Timestamp.fromMillis(now + windowSec * 1000 * 2) });
      return;
    }
    if (d.count >= max) throw new HttpsError("resource-exhausted", message);
    tx.update(ref, { count: FieldValue.increment(1) });
  });
}

export async function audit(actorUid: string | null, action: string, target: string, details: Record<string, unknown> = {}) {
  await db.collection("audit_logs").add({ actorUid, action, target, details, at: FieldValue.serverTimestamp() });
}

export async function notify(uid: string, n: { kind: string; title: string; body?: string; link?: string }) {
  await db.collection(`users/${uid}/notifications`).add({ ...n, read: false, createdAt: FieldValue.serverTimestamp() });
}

// ---------- نصوص ----------
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
export const normalizeDigits = (s: string) =>
  s.replace(ARABIC_DIGITS, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d) >= 0 ? "٠١٢٣٤٥٦٧٨٩".indexOf(d) : "۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

export function cleanText(input: unknown, max: number): string {
  if (typeof input !== "string") throw new HttpsError("invalid-argument", "النص غير صالح.");
  const s = input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!s) throw new HttpsError("invalid-argument", "اكتب شيئاً قبل الإرسال.");
  if (s.length > max) throw new HttpsError("invalid-argument", `النص أطول من المسموح (${max} حرفاً).`);
  return s;
}

const LINK_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|sa|me|io|ly|gg|co|app|link|xyz|info|tv)\b|t\.me|wa\.me|bit\.ly|snapchat|tiktok|instagram|discord)/i;
export const hasLink = (s: string) => LINK_RE.test(s);
// أرقام جوال أو أي سلسلة أرقام طويلة — لمنع تبادل وسائل التواصل
export const hasContact = (s: string) => /(\+?\d[\d\s-]{7,}\d)|(@[a-z0-9_.]{3,})/i.test(normalizeDigits(s));

export async function blockedWords(): Promise<string[]> {
  const snap = await db.doc("school_settings/moderation").get();
  return (snap.data()?.blockedWords as string[] | undefined) ?? [];
}
export function containsBlocked(text: string, words: string[]) {
  const t = text.toLowerCase();
  return words.some((w) => w && t.includes(w.toLowerCase()));
}

// ---------- جوال ورموز ----------
/** يحوّل الجوال السعودي إلى E.164: +9665XXXXXXXX */
export function normalizePhone(raw: string): string | null {
  let p = normalizeDigits(String(raw)).replace(/[\s\-()]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (/^05\d{8}$/.test(p)) p = "+966" + p.slice(1);
  if (/^5\d{8}$/.test(p)) p = "+966" + p;
  if (/^9665\d{8}$/.test(p)) p = "+" + p;
  return /^\+9665\d{8}$/.test(p) ? p : null;
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const studentIdForPhone = (phone: string) => "s_" + sha256("student:" + phone).slice(0, 24);

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // بدون أحرف ملتبسة
export function generateCode(len = 8) {
  let c = "";
  for (let i = 0; i < len; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return c;
}
export const codeHash = (code: string, phone: string) => sha256(`invite:${code.toUpperCase().replace(/[\s-]/g, "")}:${phone}`);

export function assert(cond: unknown, msg: string, code: "invalid-argument" | "failed-precondition" | "not-found" | "permission-denied" = "invalid-argument"): asserts cond {
  if (!cond) throw new HttpsError(code, msg);
}
