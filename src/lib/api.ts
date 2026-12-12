import {
  collection, doc, getDoc, getDocs, increment, query, serverTimestamp, where, writeBatch, setDoc, updateDoc,
  Timestamp, type WriteBatch, type DocumentData,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, getAuth,
  connectAuthEmulator, type Auth,
} from "firebase/auth";
import { initializeApp, getApps } from "firebase/app";
import { auth, db, firebaseOptions, isEmulator } from "./firebase";
import { ROLE_LABEL, STAFF } from "./roles";
import type { Comment, Competition, Post, Role, UserProfile } from "./types";

/**
 * على الخطة المجانية لا توجد دوال خادم: كل عملية هنا دفعة كتابة واحدة تتحقق منها
 * قواعد Firestore بالكامل (firestore.rules). أي تلاعب من المتصفح يُرفض هناك.
 */

export class AppError extends Error {}
const fail = (m: string): never => { throw new AppError(m); };

export const STUDENT_DOMAIN = "students.almunthir.invalid";
export const studentEmail = (username: string) => `${username.trim().toLowerCase()}@${STUDENT_DOMAIN}`;
const today = () => Math.floor(Date.now() / 86400000);

// حروف لا تلتبس عند الطباعة والقراءة
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const USER_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const randomFrom = (alphabet: string, len: number) => {
  const out: string[] = [];
  const buf = new Uint32Array(len * 2);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    for (const n of buf) { if (out.length < len && n < Math.floor(2 ** 32 / alphabet.length) * alphabet.length) out.push(alphabet[n % alphabet.length]); }
  }
  return out.join("");
};
export const normalizeCode = (c: string) => c.toUpperCase().replace(/[\s-]/g, "");
async function sha256hex(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}
const codeHash = (code: string) => sha256hex(`invite:${normalizeCode(code)}`);

async function me(): Promise<{ uid: string; p: UserProfile }> {
  const u = auth.currentUser ?? fail("سجّل دخولك أولاً.");
  const s = await getDoc(doc(db, "users", u.uid));
  if (!s.exists()) fail("حسابك غير مفعّل بعد.");
  const p = s.data() as UserProfile;
  if (p.status !== "active") fail("هذا الحساب موقوف. راجع إدارة المدرسة.");
  return { uid: u.uid, p };
}
const classOf = (p: UserProfile) => (p.role === "student" && p.grade ? `${p.grade}/${p.section}` : null);

/** دفعة تبدأ بسجل تدقيق باسم المنفذ؛ القواعد ترفض العمليات الحساسة دون auditRef صالح. */
export function auditedBatch(uid: string, action: string, target: string, details?: Record<string, unknown>) {
  const b = writeBatch(db);
  const ref = doc(collection(db, "audit_logs"));
  b.set(ref, { actorUid: uid, action, target, at: serverTimestamp(), ...(details ? { details } : {}) });
  return { b, auditRef: ref.id };
}
export async function audit(action: string, target: string, details?: Record<string, unknown>) {
  const u = auth.currentUser;
  if (!u) return;
  const { b } = auditedBatch(u.uid, action, target, details);
  await b.commit().catch(() => {});
}

function notifyIn(b: WriteBatch, by: string, to: string, n: { kind: string; title: string; body: string; link: string }) {
  b.set(doc(collection(db, "users", to, "notifications")), { ...n, title: n.title.slice(0, 80), body: n.body.slice(0, 160), read: false, by, createdAt: serverTimestamp() });
}

async function rateDoc(uid: string) {
  const s = await getDoc(doc(db, "rate", uid));
  return (s.exists() ? s.data() : {}) as { cAt?: Timestamp; cDay?: number; cN?: number; rAt?: Timestamp; rDay?: number; rN?: number };
}

// ---------- الفلاتر (نفس فحوص القواعد، لرسالة واضحة قبل الإرسال) ----------
const normDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
export const hasLink = (s: string) => /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|sa|me|ly|io|gg|co|app|link|xyz|tv|info)\b)/i.test(s);
export const hasContact = (s: string) => /([0-9][0-9 -]{7,}[0-9])|(@[a-z0-9_.]{3,})/i.test(normDigits(s));

// =====================================================================
// الحسابات
// =====================================================================

/** دخول الطالب: اسم الدخول وكلمة المرور (لا رسائل SMS على الخطة المجانية). */
export function studentLogin(username: string, password: string) {
  return signInWithEmailAndPassword(auth, studentEmail(username), password);
}

/**
 * تفعيل حساب طالب: اسم الدخول + رمز التفعيل من الإدارة + كلمة مرور يختارها الطالب.
 * الاسم والصف والفصل تؤخذ من السجل المعتمد، والقواعد تتحقق من بصمة الرمز.
 */
export async function claimStudentAccount(input: { username: string; code: string; password: string }) {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9]{6,12}$/.test(username)) fail("اسم الدخول غير صحيح.");
  const code = normalizeCode(input.code);
  if (code.length < 6) fail("رمز التفعيل غير صحيح.");
  if (input.password.length < 8) fail("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");

  const u = await getDoc(doc(db, "usernames", username));
  if (!u.exists()) fail("اسم الدخول غير موجود. تأكد منه أو راجع رائد النشاط.");
  const roster = u.data() as { studentId: string; fullName: string; grade: string; section: string };

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, studentEmail(username), input.password);
  } catch (e) {
    if ((e as { code?: string }).code !== "auth/email-already-in-use") throw e;
    // محاولة سابقة لم تكتمل (رمز خاطئ مثلاً): نكمل بنفس كلمة المرور
    try { cred = await signInWithEmailAndPassword(auth, studentEmail(username), input.password); }
    catch { fail("هذا الحساب مفعّل مسبقاً. سجّل دخولك، أو اطلب من رائد النشاط إعادة إصدار بياناتك."); }
  }
  const uid = cred!.user.uid;
  const existing = await getDoc(doc(db, "users", uid)).catch(() => null);
  if (existing?.exists()) return { name: (existing.data() as UserProfile).displayName };

  const b = writeBatch(db);
  b.update(doc(db, "students", roster.studentId), { claimedBy: uid, claimedAt: serverTimestamp(), claimProof: code });
  b.set(doc(db, "users", uid), {
    displayName: roster.fullName, role: "student", grade: roster.grade, section: roster.section, studentId: roster.studentId,
    avatar: "a1", bio: "", badges: [], status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  try { await b.commit(); }
  catch {
    await signOut(auth);
    fail("رمز التفعيل غير صحيح، أو أن الحساب ينتظر موافقة ولي الأمر. راجع رائد النشاط.");
  }
  await audit("student.claim", `students/${roster.studentId}`);
  return { name: roster.fullName };
}

export interface ImportRow { fullName: string; grade: string; section: string; guardianConsent: boolean }
export interface ImportResult { row: number; fullName: string; username?: string; code?: string; error?: string; className?: string }

/** استيراد الطلاب: يولّد اسم دخول ورمز تفعيل لكل طالب، ويحفظ بصمة الرمز فقط. الرموز تظهر مرة واحدة. */
export async function importStudents(rows: ImportRow[]): Promise<ImportResult[]> {
  const { uid } = await me();
  if (!rows.length || rows.length > 500) fail("أرسل من 1 إلى 500 طالب في الدفعة الواحدة.");
  const existing = await getDocs(collection(db, "students"));
  const seen = new Set(existing.docs.map((d) => `${d.data().fullName}|${d.data().grade}|${d.data().section}`));
  const out: ImportResult[] = [];
  const ready: Array<{ i: number; r: ImportRow; username: string; code: string }> = [];
  rows.forEach((r, i) => {
    const fullName = r.fullName.trim().replace(/\s+/g, " ");
    const base = { row: i + 1, fullName, className: `${r.grade}/${r.section}` };
    if (fullName.length < 5 || fullName.length > 80) return out.push({ ...base, error: "الاسم غير مكتمل" });
    if (!["1", "2", "3"].includes(r.grade)) return out.push({ ...base, error: "الصف يجب أن يكون 1 أو 2 أو 3" });
    if (!/^[0-9]{1,2}$/.test(r.section)) return out.push({ ...base, error: "الفصل يجب أن يكون رقماً" });
    const key = `${fullName}|${r.grade}|${r.section}`;
    if (seen.has(key)) return out.push({ ...base, error: "مسجل مسبقاً" });
    seen.add(key);
    ready.push({ i, r: { ...r, fullName }, username: randomFrom(USER_ALPHABET, 8), code: randomFrom(CODE_ALPHABET, 8) });
  });
  for (let k = 0; k < ready.length; k += 150) {
    const chunk = ready.slice(k, k + 150);
    const { b, auditRef } = auditedBatch(uid, "students.import", "students", { count: chunk.length });
    for (const it of chunk) {
      const ref = doc(collection(db, "students"));
      b.set(ref, {
        fullName: it.r.fullName, grade: it.r.grade, section: it.r.section, username: it.username,
        codeHash: await codeHash(it.code), guardianConsent: it.r.guardianConsent, active: true,
        claimedBy: null, claimedAt: null, claimProof: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef,
      });
      b.set(doc(db, "usernames", it.username), { studentId: ref.id, fullName: it.r.fullName, grade: it.r.grade, section: it.r.section });
    }
    await b.commit();
    for (const it of chunk) out.push({ row: it.i + 1, fullName: it.r.fullName, username: it.username, code: it.code, className: `${it.r.grade}/${it.r.section}` });
  }
  return out.sort((a, b) => a.row - b.row);
}

/**
 * إعادة إصدار بيانات دخول طالب (رمز ضائع أو كلمة مرور منسية): اسم دخول ورمز جديدان،
 * والحساب القديم يُحال للتقاعد. الأوسمة مرتبطة بسجل الطالب فتنتقل معه.
 */
export async function reissueStudent(studentId: string): Promise<{ username: string; code: string }> {
  const { uid } = await me();
  const sRef = doc(db, "students", studentId);
  const s = await getDoc(sRef);
  if (!s.exists()) fail("الطالب غير موجود.");
  const st = s.data()!;
  const username = randomFrom(USER_ALPHABET, 8);
  const code = randomFrom(CODE_ALPHABET, 8);
  const { b, auditRef } = auditedBatch(uid, "students.reissue", `students/${studentId}`);
  if (st.username) b.delete(doc(db, "usernames", st.username));
  b.set(doc(db, "usernames", username), { studentId, fullName: st.fullName, grade: st.grade, section: st.section });
  b.update(sRef, { username, codeHash: await codeHash(code), claimedBy: null, claimedAt: null, claimProof: null, updatedAt: serverTimestamp(), auditRef });
  if (st.claimedBy) b.update(doc(db, "users", st.claimedBy), { status: "retired", updatedAt: serverTimestamp(), auditRef });
  await b.commit();
  return { username, code };
}

export async function updateStudent(studentId: string, patch: { guardianConsent?: boolean; active?: boolean }) {
  const { uid } = await me();
  const { b, auditRef } = auditedBatch(uid, "students.update", `students/${studentId}`, patch);
  b.update(doc(db, "students", studentId), { ...patch, updatedAt: serverTimestamp(), auditRef });
  await b.commit();
}

/** تطبيق ثانوي لإنشاء حساب منسوب دون تسجيل خروج المدير الحالي */
function secondaryAuth(): Auth {
  const name = "staff-provisioning";
  const a = getApps().find((x) => x.name === name) ?? initializeApp(firebaseOptions, name);
  const sa = getAuth(a);
  if (isEmulator && !(sa as unknown as { _emu?: boolean })._emu) {
    connectAuthEmulator(sa, "http://127.0.0.1:9099", { disableWarnings: true });
    (sa as unknown as { _emu?: boolean })._emu = true;
  }
  sa.languageCode = "ar";
  return sa;
}

/** إنشاء حساب منسوب: يُرسل له بريد لتعيين كلمة المرور بنفسه، ولا يرى أحد كلمة مروره. */
export async function createStaffAccount(input: { email: string; displayName: string; role: Role; title?: string }) {
  const { uid, p } = await me();
  if (!["principal", "sysadmin"].includes(p.role)) fail("إنشاء حسابات المنسوبين للمدير ومدير النظام فقط.");
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith(`@${STUDENT_DOMAIN}`)) fail("البريد الإلكتروني غير صحيح.");
  if (!STAFF.includes(input.role)) fail("الدور غير صالح.");
  const displayName = input.displayName.trim().replace(/\s+/g, " ");
  if (displayName.length < 3) fail("اكتب الاسم كاملاً.");

  const sa = secondaryAuth();
  let newUid: string;
  try {
    const cred = await createUserWithEmailAndPassword(sa, email, randomFrom(CODE_ALPHABET + USER_ALPHABET, 32));
    newUid = cred.user.uid;
  } catch (e) {
    if ((e as { code?: string }).code === "auth/email-already-in-use") fail("هذا البريد مسجل مسبقاً في المنصة.");
    throw e;
  }
  const { b, auditRef } = auditedBatch(uid, "staff.create", `users/${newUid}`, { role: input.role });
  b.set(doc(db, "users", newUid), {
    displayName, role: input.role, title: (input.title ?? "").slice(0, 60), avatar: "a1", bio: "", badges: [], status: "active",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef,
  });
  b.set(doc(db, "teachers", newUid), { email, displayName, role: input.role, title: (input.title ?? "").slice(0, 60), createdBy: uid, createdAt: serverTimestamp() });
  await b.commit();
  await sendPasswordResetEmail(sa, email).catch(() => {});
  await signOut(sa);
  return { uid: newUid };
}

export async function setUserRole(target: string, role: Role) {
  const { uid } = await me();
  if (target === uid) fail("لا يمكنك تغيير دورك بنفسك.");
  const { b, auditRef } = auditedBatch(uid, "user.role", `users/${target}`, { to: role });
  b.update(doc(db, "users", target), { role, updatedAt: serverTimestamp(), auditRef });
  b.update(doc(db, "teachers", target), { role });
  await b.commit();
}

export async function setUserStatus(target: string, status: "active" | "suspended", reason = "") {
  const { uid } = await me();
  if (target === uid) fail("لا يمكنك إيقاف حسابك.");
  const { b, auditRef } = auditedBatch(uid, `user.${status}`, `users/${target}`, { reason: reason.slice(0, 300) });
  b.update(doc(db, "users", target), { status, updatedAt: serverTimestamp(), auditRef });
  await b.commit();
}

// =====================================================================
// التعليقات والتفاعل
// =====================================================================

export async function submitComment(input: { postId: string; body: string; parentId?: string | null }, canModerate: boolean) {
  const { uid, p } = await me();
  const body = input.body.trim().replace(/\n{3,}/g, "\n\n");
  if (!body) fail("اكتب تعليقك أولاً.");
  if (body.length > 600) fail("التعليق أطول من 600 حرف.");
  const staff = STAFF.includes(p.role);
  if (!staff && hasLink(body)) fail("الروابط غير مسموحة في التعليقات.");
  if (!staff && hasContact(body)) fail("لا تشارك أرقام الجوال أو حسابات التواصل في التعليقات.");

  const [settings, rate] = await Promise.all([getDoc(doc(db, "school_settings", "general")), rateDoc(uid)]);
  if (rate.cAt && Date.now() - rate.cAt.toMillis() < 15_000) fail("تمهّل شوي، انتظر لحظات قبل تعليقك الجاي.");
  const n = rate.cDay === today() ? (rate.cN ?? 0) + 1 : 1;
  if (n > 40) fail("وصلت للحد اليومي من التعليقات.");
  const s = (settings.data() ?? {}) as { preModeration?: boolean; staffCommentsAutoApprove?: boolean };
  const approved = canModerate || (staff && s.staffCommentsAutoApprove !== false) || s.preModeration === false;

  const b = writeBatch(db);
  const ref = doc(collection(db, "comments"));
  b.set(ref, {
    postId: input.postId, parentId: input.parentId ?? null, authorId: uid, authorName: p.displayName, authorRole: p.role,
    authorRoleLabel: ROLE_LABEL[p.role], authorClass: classOf(p), authorAvatar: p.avatar ?? null, body,
    status: approved ? "approved" : "pending", createdAt: serverTimestamp(),
  });
  b.set(doc(db, "rate", uid), { cAt: serverTimestamp(), cDay: today(), cN: n }, { merge: true });
  if (approved) b.update(doc(db, "posts", input.postId), { "counts.comments": increment(1), lastCommentId: ref.id });
  try { await b.commit(); }
  catch (e) {
    if ((e as { code?: string }).code === "permission-denied") fail("تعذر نشر التعليق. تأكد أنه خالٍ من الكلمات غير اللائقة، أو أن التعليقات مفتوحة على المنشور.");
    throw e;
  }
  return { id: ref.id, status: approved ? "approved" : "pending" } as const;
}

export async function moderateComment(c: Pick<Comment, "id" | "postId" | "authorId" | "body" | "status">, decision: "approve" | "reject" | "remove") {
  const { uid } = await me();
  const next = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "removed";
  if (c.status === next) return;
  const { b, auditRef } = auditedBatch(uid, `comment.${decision}`, `comments/${c.id}`);
  b.update(doc(db, "comments", c.id), { status: next, moderatedBy: uid, moderatedAt: serverTimestamp(), auditRef });
  const delta = c.status !== "approved" && next === "approved" ? 1 : c.status === "approved" && next !== "approved" ? -1 : 0;
  if (delta) b.update(doc(db, "posts", c.postId), { "counts.comments": increment(delta), lastCommentId: c.id });
  if (next === "approved" && c.authorId !== uid) notifyIn(b, uid, c.authorId, { kind: "comment_approved", title: "تم نشر تعليقك", body: c.body.slice(0, 80), link: `/p/${c.postId}` });
  await b.commit();
}

export async function toggleReaction(postId: string, liked: boolean): Promise<boolean> {
  const { uid } = await me();
  const rate = await rateDoc(uid);
  if (rate.rAt && Date.now() - rate.rAt.toMillis() < 1000) fail("تمهّل شوي.");
  const n = rate.rDay === today() ? (rate.rN ?? 0) + 1 : 1;
  if (n > 300) fail("وصلت للحد اليومي من التفاعلات.");
  const b = writeBatch(db);
  const r = doc(db, "reactions", `${postId}_${uid}`);
  if (liked) b.delete(r);
  else b.set(r, { postId, uid, createdAt: serverTimestamp() });
  b.update(doc(db, "posts", postId), { "counts.likes": increment(liked ? -1 : 1) });
  b.set(doc(db, "rate", uid), { rAt: serverTimestamp(), rDay: today(), rN: n }, { merge: true });
  await b.commit();
  return !liked;
}

/** مشاهدة واحدة لكل عضو ومنشور (الزوار لا يُحتسبون على الخطة المجانية لتوفير الحصة). */
export async function recordView(postId: string) {
  const u = auth.currentUser;
  if (!u) return;
  const b = writeBatch(db);
  b.set(doc(db, "post_views", `${postId}_${u.uid}`), { postId, uid: u.uid, at: serverTimestamp() });
  b.update(doc(db, "posts", postId), { "counts.views": increment(1) });
  await b.commit();
}

export async function reportContent(input: { targetType: "post" | "comment"; targetId: string; postId: string; excerpt: string; reason: string; note?: string }) {
  const { uid } = await me();
  const ref = doc(db, "reports", `${input.targetType}_${input.targetId}_${uid}`);
  try {
    await setDoc(ref, {
      targetType: input.targetType, targetId: input.targetId, postId: input.postId, excerpt: input.excerpt.slice(0, 160),
      reason: input.reason, note: (input.note ?? "").slice(0, 300), reporterId: uid, status: "open", createdAt: serverTimestamp(),
    });
  } catch (e) {
    if ((e as { code?: string }).code === "permission-denied") fail("أرسلت بلاغاً عن هذا المحتوى من قبل. شكراً لك.");
    throw e;
  }
}

/** المنشورات المجدولة: أول عضو يفتح المنصة بعد حلول الموعد ينشرها (القواعد تتحقق من الموعد). */
export async function publishDueScheduled() {
  if (!auth.currentUser) return;
  const due = await getDocs(query(collection(db, "schedule"), where("publishAt", "<=", Timestamp.now())));
  for (const d of due.docs.slice(0, 20)) {
    await updateDoc(doc(db, "posts", d.id), { status: "published" }).catch(() => {});
    await import("firebase/firestore").then(({ deleteDoc }) => deleteDoc(d.ref)).catch(() => {});
  }
}

// =====================================================================
// المسابقات
// =====================================================================

export interface CompetitionInput {
  postId?: string;
  kind: Competition["kind"]; topic: Competition["topic"];
  title: string; question: string; body?: string;
  options: string[]; answerIndex?: number;
  startsAt: number; endsAt: number;
  visibility: "public" | "members"; categoryId?: string | null; featured?: boolean; allowComments?: boolean;
}

export async function saveCompetition(d: CompetitionInput): Promise<{ postId: string }> {
  const { uid, p } = await me();
  const title = d.title.trim().slice(0, 140);
  const question = d.question.trim().slice(0, 500);
  if (question.length < 2) fail("اكتب السؤال.");
  if (!(d.endsAt > d.startsAt)) fail("موعد النهاية يجب أن يكون بعد البداية.");
  let options: { id: string; label: string }[] = [];
  if (d.kind !== "challenge") {
    const labels = d.options.map((o) => o.trim()).filter(Boolean);
    if (labels.length < 2 || labels.length > 6) fail("أضف من خيارين إلى ستة خيارات.");
    options = labels.map((label, i) => ({ id: `o${i + 1}`, label: label.slice(0, 120) }));
  }
  let answerKey: string | null = null;
  if (d.kind === "quiz") {
    if (d.answerIndex == null || d.answerIndex < 0 || d.answerIndex >= options.length) fail("حدد الإجابة الصحيحة.");
    answerKey = options[d.answerIndex!].id;
  }
  const ref = d.postId ? doc(db, "posts", d.postId) : doc(collection(db, "posts"));
  const prevSnap = d.postId ? await getDoc(ref) : null;
  const prev = prevSnap?.exists() ? (prevSnap.data() as Post).competition : undefined;
  if (prev && prev.entriesCount > 0 && (prev.kind !== d.kind || JSON.stringify(prev.options) !== JSON.stringify(options)))
    fail("لا يمكن تغيير الأسئلة أو الخيارات بعد بدء المشاركات.");

  const competition = {
    kind: d.kind, topic: d.topic, question, options,
    startsAt: Timestamp.fromMillis(d.startsAt), endsAt: Timestamp.fromMillis(d.endsAt), daily: d.topic === "daily",
    entriesCount: prev?.entriesCount ?? 0,
    tally: d.kind === "poll" ? (prev?.tally ?? Object.fromEntries(options.map((o) => [o.id, 0]))) : null,
    winners: prev?.winners ?? [], announced: prev?.announced ?? false, revealedAnswer: prev?.revealedAnswer ?? null,
  };
  const base: DocumentData = {
    type: "competition", title, body: (d.body ?? "").slice(0, 4000), media: [], visibility: d.visibility,
    categoryId: d.categoryId ?? null, status: "published", featured: d.featured === true, allowComments: d.allowComments === true,
    competition, updatedAt: serverTimestamp(),
  };
  const b = writeBatch(db);
  if (prevSnap?.exists()) b.update(ref, base);
  else b.set(ref, {
    ...base, publishAt: Timestamp.now(), createdAt: serverTimestamp(), counts: { likes: 0, comments: 0, views: 0 },
    authorId: uid, authorName: p.displayName, authorRole: p.role, authorRoleLabel: ROLE_LABEL[p.role],
  });
  b.set(doc(db, "competitions", ref.id), { answerKey, updatedBy: uid, updatedAt: serverTimestamp() });
  await b.commit();
  await audit(prevSnap ? "competition.update" : "competition.create", `posts/${ref.id}`);
  return { postId: ref.id };
}

/**
 * حذف مسابقة: المنشور ومفتاح إجابتها في دفعة واحدة مع سجل تدقيق، ثم مشاركاتها.
 * القواعد لا تسمح بحذف المشاركات إلا بعد زوال المنشور، فلا يختل عداد مسابقة قائمة.
 */
export async function deleteCompetition(post: Post) {
  const { uid } = await me();
  const { b } = auditedBatch(uid, "competition.delete", `posts/${post.id}`, { title: post.title, entries: post.competition?.entriesCount ?? 0 });
  b.delete(doc(db, "posts", post.id));
  b.delete(doc(db, "competitions", post.id));
  await b.commit();
  const entries = await getDocs(query(collection(db, "competition_entries"), where("postId", "==", post.id)));
  for (let k = 0; k < entries.docs.length; k += 400) {
    const eb = writeBatch(db);
    entries.docs.slice(k, k + 400).forEach((d) => eb.delete(d.ref));
    await eb.commit();
  }
}

export async function submitCompetitionEntry(post: Post, answer: string) {
  const { uid, p } = await me();
  const c = post.competition ?? fail("المسابقة غير متاحة.");
  const now = Date.now();
  if (now < c!.startsAt.toMillis()) fail("المسابقة لم تبدأ بعد.");
  if (now > c!.endsAt.toMillis()) fail("انتهى وقت المشاركة.");
  const value = c!.kind === "challenge" ? answer.trim().slice(0, 1000) : answer;
  if (!value) fail(c!.kind === "challenge" ? "اكتب مشاركتك." : "اختر إجابة.");
  const entry = doc(db, "competition_entries", `${post.id}_${uid}`);
  if ((await getDoc(entry).catch(() => null))?.exists()) fail("سجلت مشاركتك من قبل. بالتوفيق!");
  const b = writeBatch(db);
  b.set(entry, { postId: post.id, uid, name: p.displayName, role: p.role, className: classOf(p), answer: value, createdAt: serverTimestamp() });
  b.update(doc(db, "posts", post.id), {
    "competition.entriesCount": increment(1),
    ...(c!.kind === "poll" ? { [`competition.tally.${value}`]: increment(1) } : {}),
  });
  await b.commit();
}

/** إعلان الفائزين: سحب عشوائي عادل (crypto) بين الإجابات الصحيحة من الطلاب، أو اختيار يدوي للتحديات. */
export async function announceWinners(post: Post, mode: "draw" | "manual", opts: { count?: number; uids?: string[] } = {}) {
  const { uid } = await me();
  const c = post.competition ?? fail("المسابقة غير موجودة.");
  if (Date.now() <= c!.endsAt.toMillis()) fail("أعلن النتائج بعد انتهاء المسابقة.");
  const [entriesSnap, keySnap] = await Promise.all([
    getDocs(query(collection(db, "competition_entries"), where("postId", "==", post.id))),
    getDoc(doc(db, "competitions", post.id)),
  ]);
  const entries = entriesSnap.docs.map((d) => d.data() as { uid: string; name: string; className: string | null; role: Role; answer: string });
  const answerKey = (keySnap.data()?.answerKey as string | null) ?? null;
  let picked: typeof entries = [];
  if (mode === "manual") {
    const set = new Set(opts.uids ?? []);
    picked = entries.filter((e) => set.has(e.uid));
    if (!picked.length || picked.length > 10) fail("اختر من فائز إلى عشرة.");
  } else {
    if (c!.kind !== "quiz") fail("السحب متاح لمسابقات الأسئلة فقط.");
    const pool = entries.filter((e) => e.role === "student" && e.answer === answerKey);
    const count = Math.min(Math.max(opts.count ?? 1, 1), 10);
    for (let i = 0; i < count && pool.length; i++) {
      const r = crypto.getRandomValues(new Uint32Array(1))[0] % pool.length;
      picked.push(pool.splice(r, 1)[0]);
    }
  }
  const winners = picked.map((w) => ({ uid: w.uid, name: w.name, className: w.className ?? null }));
  const { b, auditRef } = auditedBatch(uid, "competition.announce", `posts/${post.id}`, { mode, winners: winners.map((w) => w.uid), pool: entries.length });
  b.update(doc(db, "posts", post.id), {
    "competition.winners": winners, "competition.announced": true, "competition.revealedAnswer": answerKey, updatedAt: serverTimestamp(), auditRef,
  });
  for (const w of winners) notifyIn(b, uid, w.uid, { kind: "winner", title: "مبروك! فزت في المسابقة", body: post.title || c!.question, link: `/competitions/${post.id}` });
  await b.commit();
  return { winners, correctCount: entries.filter((e) => e.answer === answerKey).length };
}

/** رسالة خطأ عربية واضحة لأي خطأ من Firebase. */
export function errorMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  if (typeof navigator !== "undefined" && !navigator.onLine) return "أنت غير متصل بالإنترنت. تحقق من الاتصال وحاول مرة ثانية.";
  if (e && typeof e === "object" && "code" in e) {
    const c = String((e as { code: string }).code).replace(/^(auth|firestore)\//, "");
    const map: Record<string, string> = {
      "permission-denied": "لا تملك صلاحية تنفيذ هذا الإجراء.",
      unauthenticated: "سجّل دخولك أولاً.",
      "not-found": "المحتوى غير موجود أو حُذف.",
      unavailable: "الخدمة غير متاحة حالياً. حاول بعد قليل.",
      "resource-exhausted": "وصلت المنصة لحد الاستخدام اليومي المجاني. حاول غداً أو راجع الإدارة.",
      "quota-exceeded": "وصلت المنصة لحد الاستخدام اليومي المجاني. حاول غداً.",
      "too-many-requests": "محاولات كثيرة. انتظر قليلاً ثم حاول.",
      "invalid-credential": "بيانات الدخول غير صحيحة.",
      "wrong-password": "بيانات الدخول غير صحيحة.",
      "user-not-found": "بيانات الدخول غير صحيحة.",
      "invalid-email": "البريد الإلكتروني غير صحيح.",
      "weak-password": "كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.",
      "user-disabled": "هذا الحساب موقوف. راجع إدارة المدرسة.",
      "failed-precondition": "تعذر تنفيذ الطلب في الوضع الحالي.",
      "network-request-failed": "تعذر الاتصال. تحقق من الإنترنت.",
    };
    return map[c] ?? "حدث خطأ غير متوقع. حاول مرة ثانية.";
  }
  return "حدث خطأ غير متوقع. حاول مرة ثانية.";
}
