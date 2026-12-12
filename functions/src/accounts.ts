import { onCall, HttpsError } from "firebase-functions/v2/https";
import { LIMITS, Role, ROLES, STAFF_ROLES } from "./config";
import {
  db, auth, FieldValue, requireMember, requireCap, isSuper, rateLimit, audit, assert,
  normalizePhone, studentIdForPhone, generateCode, codeHash, cleanText,
} from "./util";
import { callOpts } from "./opts";

const GRADES = ["1", "2", "3"]; // أول، ثاني، ثالث متوسط

/**
 * ربط حساب طالب بسجل الطلاب المعتمد.
 * المتطلبات: تسجيل دخول بالجوال (Firebase Phone Auth) + رمز التسجيل الصادر من الإدارة + تطابق الصف والفصل.
 * الاسم والصف والفصل تؤخذ من السجل المعتمد وليس من إدخال المستخدم.
 */
export const claimStudentAccount = onCall(callOpts, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "تحقق من رقم جوالك أولاً.");
  const phone = req.auth.token.phone_number as string | undefined;
  assert(phone, "يجب التحقق من رقم الجوال قبل ربط الحساب.", "failed-precondition");
  await rateLimit(`claim_${req.auth.uid}`, 3600, LIMITS.claimAttemptsPerHour, "محاولات كثيرة. حاول بعد ساعة أو راجع رائد النشاط.");

  const { code, grade, section } = (req.data ?? {}) as { code?: string; grade?: string; section?: string };
  assert(typeof code === "string" && code.length >= 6 && code.length <= 16, "رمز التسجيل غير صحيح.");
  assert(typeof grade === "string" && typeof section === "string", "اختر الصف والفصل.");

  const uid = req.auth.uid;
  const studentRef = db.doc(`students/${studentIdForPhone(phone)}`);
  const settings = (await db.doc("school_settings/general").get()).data() ?? {};

  const result = await db.runTransaction(async (tx) => {
    const s = await tx.get(studentRef);
    // رسالة موحدة حتى لا تكشف وجود الرقم في السجل
    const mismatch = new HttpsError("failed-precondition", "البيانات لا تطابق سجل المدرسة. تأكد من الرمز والصف والفصل، أو راجع رائد النشاط.");
    if (!s.exists) throw mismatch;
    const st = s.data()!;
    if (st.codeHash !== codeHash(code, phone)) throw mismatch;
    if (String(st.grade) !== grade || String(st.section) !== section) throw mismatch;
    if (st.claimedBy && st.claimedBy !== uid) throw new HttpsError("already-exists", "هذا الطالب مرتبط بحساب آخر. راجع رائد النشاط.");
    if (st.active === false) throw new HttpsError("failed-precondition", "سجل الطالب غير مفعّل.");
    if (settings.requireGuardianConsent === true && st.guardianConsent !== true)
      throw new HttpsError("failed-precondition", "ننتظر موافقة ولي الأمر قبل تفعيل الحساب. راجع إدارة المدرسة.");

    tx.update(studentRef, { claimedBy: uid, claimedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc(`users/${uid}`), {
      displayName: st.fullName,
      role: "student",
      grade: st.grade,
      section: st.section,
      studentId: s.id,
      avatar: "a1",
      bio: "",
      badges: [],
      status: "active",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { name: st.fullName as string };
  });

  await auth.setCustomUserClaims(uid, { role: "student" });
  await audit(uid, "student.claim", `students/${studentRef.id}`);
  return { ok: true, name: result.name };
});

/** استيراد/تحديث سجل الطلاب. يعيد رموز التسجيل مرة واحدة للطباعة وتسليمها للطلاب. */
export const importStudents = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "users.manage");
  const rows = (req.data?.rows ?? []) as Array<Record<string, unknown>>;
  assert(Array.isArray(rows) && rows.length > 0 && rows.length <= 500, "أرسل من 1 إلى 500 طالب في الدفعة الواحدة.");

  const out: Array<{ row: number; fullName: string; code?: string; error?: string; studentId?: string }> = [];
  const batch = db.batch();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const fullName = typeof r.fullName === "string" ? r.fullName.trim().replace(/\s+/g, " ") : "";
    const phone = normalizePhone(String(r.phone ?? ""));
    const grade = String(r.grade ?? "").trim();
    const section = String(r.section ?? "").trim();
    if (fullName.length < 5 || fullName.length > 80) { out.push({ row: i + 1, fullName, error: "الاسم غير مكتمل" }); continue; }
    if (!phone) { out.push({ row: i + 1, fullName, error: "رقم الجوال غير صحيح" }); continue; }
    if (!GRADES.includes(grade)) { out.push({ row: i + 1, fullName, error: "الصف يجب أن يكون 1 أو 2 أو 3" }); continue; }
    if (!/^[0-9]{1,2}$/.test(section)) { out.push({ row: i + 1, fullName, error: "الفصل يجب أن يكون رقماً" }); continue; }

    const id = studentIdForPhone(phone);
    const ref = db.doc(`students/${id}`);
    const existing = await ref.get();
    if (existing.exists && existing.data()!.claimedBy) {
      batch.update(ref, { fullName, grade, section, updatedAt: FieldValue.serverTimestamp() });
      out.push({ row: i + 1, fullName, studentId: id, error: "مسجل مسبقاً — حُدّثت بياناته" });
      continue;
    }
    const code = generateCode();
    batch.set(ref, {
      fullName, phone, grade, section,
      guardianConsent: r.guardianConsent === true || r.guardianConsent === "نعم",
      codeHash: codeHash(code, phone),
      claimedBy: null, claimedAt: null, active: true,
      createdAt: existing.exists ? existing.data()!.createdAt : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    out.push({ row: i + 1, fullName, code, studentId: id });
  }
  await batch.commit();
  await audit(actor.uid, "students.import", "students", { count: rows.length });
  return { results: out };
});

export const regenerateStudentCode = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "users.manage");
  const id = String(req.data?.studentId ?? "");
  const ref = db.doc(`students/${id}`);
  const s = await ref.get();
  assert(s.exists, "الطالب غير موجود.", "not-found");
  assert(!s.data()!.claimedBy, "الطالب فعّل حسابه بالفعل.", "failed-precondition");
  const code = generateCode();
  await ref.update({ codeHash: codeHash(code, s.data()!.phone), updatedAt: FieldValue.serverTimestamp() });
  await audit(actor.uid, "students.regenerate_code", `students/${id}`);
  return { code };
});

/** إنشاء حساب منسوب (معلم/رائد نشاط/مدير). لا نتعامل مع كلمات المرور: نعيد رابط تعيين كلمة المرور. */
export const createStaffAccount = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  assert(isSuper(actor), "إنشاء حسابات المنسوبين للمدير ومدير النظام فقط.", "permission-denied");
  const email = String(req.data?.email ?? "").trim().toLowerCase();
  const displayName = cleanText(req.data?.displayName, 80);
  const title = typeof req.data?.title === "string" ? req.data.title.slice(0, 60) : "";
  const role = String(req.data?.role ?? "") as Role;
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "البريد الإلكتروني غير صحيح.");
  assert(STAFF_ROLES.includes(role), "الدور غير صالح.");
  assert(role !== "sysadmin" || actor.role === "sysadmin", "تعيين مدير نظام لمدير النظام فقط.", "permission-denied");

  let user;
  try { user = await auth.getUserByEmail(email); }
  catch { user = await auth.createUser({ email, displayName, emailVerified: false }); }

  await auth.setCustomUserClaims(user.uid, { role });
  await db.doc(`users/${user.uid}`).set({
    displayName, role, title, avatar: "a1", bio: "", badges: [], status: "active",
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await db.doc(`teachers/${user.uid}`).set({ email, displayName, role, title, createdBy: actor.uid, createdAt: FieldValue.serverTimestamp() }, { merge: true });
  const link = await auth.generatePasswordResetLink(email);
  await audit(actor.uid, "staff.create", `users/${user.uid}`, { role });
  return { uid: user.uid, setPasswordLink: link };
});

export const setUserRole = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  assert(isSuper(actor), "تغيير الأدوار للمدير ومدير النظام فقط.", "permission-denied");
  const uid = String(req.data?.uid ?? "");
  const role = String(req.data?.role ?? "") as Role;
  assert(ROLES.includes(role) && role !== "student", "الدور غير صالح.");
  assert(uid !== actor.uid, "لا يمكنك تغيير دورك بنفسك.", "failed-precondition");
  assert(role !== "sysadmin" || actor.role === "sysadmin", "تعيين مدير نظام لمدير النظام فقط.", "permission-denied");
  const target = await auth.getUser(uid);
  const current = target.customClaims?.role as Role | undefined;
  assert(current !== "student", "حسابات الطلاب مرتبطة بسجل الطلاب ولا تتحول إلى حسابات منسوبين.", "failed-precondition");
  assert(current !== "sysadmin" || actor.role === "sysadmin", "لا يمكن تعديل مدير النظام.", "permission-denied");
  await auth.setCustomUserClaims(uid, { ...(target.customClaims ?? {}), role });
  await db.doc(`users/${uid}`).update({ role, updatedAt: FieldValue.serverTimestamp() });
  await auth.revokeRefreshTokens(uid);
  await audit(actor.uid, "user.role", `users/${uid}`, { from: current, to: role });
  return { ok: true };
});

export const setUserStatus = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "users.manage");
  const uid = String(req.data?.uid ?? "");
  const status = String(req.data?.status ?? "");
  const reason = typeof req.data?.reason === "string" ? req.data.reason.slice(0, 300) : "";
  assert(["active", "suspended"].includes(status), "الحالة غير صالحة.");
  assert(uid !== actor.uid, "لا يمكنك إيقاف حسابك.", "failed-precondition");
  const target = await auth.getUser(uid);
  const targetRole = target.customClaims?.role as Role | undefined;
  if (targetRole && targetRole !== "student") assert(isSuper(actor), "إيقاف حسابات المنسوبين للإدارة العليا فقط.", "permission-denied");
  if (targetRole === "sysadmin") assert(actor.role === "sysadmin", "لا يمكن إيقاف مدير النظام.", "permission-denied");
  await auth.setCustomUserClaims(uid, { ...(target.customClaims ?? {}), suspended: status === "suspended" });
  await auth.updateUser(uid, { disabled: status === "suspended" });
  if (status === "suspended") await auth.revokeRefreshTokens(uid);
  await db.doc(`users/${uid}`).update({ status, updatedAt: FieldValue.serverTimestamp() });
  await audit(actor.uid, `user.${status}`, `users/${uid}`, { reason });
  return { ok: true };
});
