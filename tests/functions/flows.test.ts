/**
 * اختبارات تكامل للدوال على Firebase Emulators (auth + firestore + functions + storage).
 * تُشغّل بيانات البذرة أولاً، ثم تتحقق من المسارات الحساسة أمنياً.
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { initializeApp, deleteApp, type FirebaseApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signInWithCustomToken } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, getDoc } from "firebase/firestore";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";

const require = createRequire(new URL("../../functions/package.json", import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
const { initializeApp: adminInit, getApps } = require("firebase-admin/app");
const { getFirestore: adminDb } = require("firebase-admin/firestore");
const { getAuth: adminAuth } = require("firebase-admin/auth");
if (!getApps().length) adminInit({ projectId: "demo-almunthir" });
const A = { db: adminDb(), auth: adminAuth() };

let n = 0;
async function client(login: { email?: string; uid?: string }) {
  const app: FirebaseApp = initializeApp({ apiKey: "demo", projectId: "demo-almunthir", authDomain: "x" }, `c${n++}`);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const fns = getFunctions(app, "me-central2"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  if (login.email) await signInWithEmailAndPassword(auth, login.email, "demo-password");
  if (login.uid) await signInWithCustomToken(auth, await A.auth.createCustomToken(login.uid));
  const call = <T = unknown>(name: string, data: unknown) => httpsCallable(fns, name)(data).then((r) => r.data as T);
  return { app, auth, db, call, close: () => deleteApp(app) };
}
async function code(p: Promise<unknown>) {
  try { await p; return "ok"; } catch (e) { return (e as { code: string }).code.replace("functions/", ""); }
}

beforeAll(() => {
  execFileSync("node", ["scripts/seed-emulator.mjs"], { stdio: "ignore" });
}, 240_000);

describe("تفعيل حساب الطالب", () => {
  it("يرفض الرمز الخاطئ والصف الخاطئ، ويقبل البيانات المطابقة", async () => {
    const uid = "new-student";
    await A.auth.createUser({ uid, phoneNumber: "+966500000003" }).catch(() => {});
    const c = await client({ uid });
    expect(await code(c.call("claimStudentAccount", { code: "WRONG123", grade: "1", section: "2" }))).toBe("failed-precondition");
    expect(await code(c.call("claimStudentAccount", { code: "DEMO4567", grade: "2", section: "2" }))).toBe("failed-precondition");
    const r = await c.call<{ name: string }>("claimStudentAccount", { code: "DEMO4567", grade: "1", section: "2" });
    expect(r.name).toBe("طالب تجريبي ثالث");
    expect((await A.auth.getUser(uid)).customClaims?.role).toBe("student");
    // لا يمكن لرقم آخر استخدام نفس الرمز
    await A.auth.createUser({ uid: "intruder", phoneNumber: "+966599999999" }).catch(() => {});
    const i = await client({ uid: "intruder" });
    expect(await code(i.call("claimStudentAccount", { code: "DEMO4567", grade: "1", section: "2" }))).toBe("failed-precondition");
    await c.close(); await i.close();
  });
  it("حساب بلا جوال لا يستطيع التفعيل", async () => {
    await A.auth.createUser({ uid: "no-phone" }).catch(() => {});
    const c = await client({ uid: "no-phone" });
    expect(await code(c.call("claimStudentAccount", { code: "DEMO4567", grade: "1", section: "2" }))).toBe("failed-precondition");
    await c.close();
  });
});

describe("التعليقات والمراجعة", () => {
  it("فلترة الروابط وأرقام التواصل والكلمات الممنوعة", async () => {
    const s = await client({ uid: "stu-2" });
    expect(await code(s.call("submitComment", { postId: "lab", body: "شوفوا www.example.com" }))).toBe("invalid-argument");
    expect(await code(s.call("submitComment", { postId: "lab", body: "كلموني 0551234567" }))).toBe("invalid-argument");
    expect(await code(s.call("submitComment", { postId: "lab", body: "هذي كلمةممنوعة" }))).toBe("invalid-argument");
    expect(await code(s.call("submitComment", { postId: "pending", body: "تعليق" }))).toBe("not-found");
    await s.close();
  });
  it("تعليق الطالب معلّق، لا يراه غيره، ويعتمده المشرف فيزيد العداد", async () => {
    const s = await client({ uid: "stu-1" });
    const before = (await A.db.doc("posts/sports").get()).data().counts.comments;
    const r = await s.call<{ id: string; status: string }>("submitComment", { postId: "sports", body: "يوم رائع!" });
    expect(r.status).toBe("pending");
    const other = await client({ uid: "stu-2" });
    expect(await code(getDoc(doc(other.db, "comments", r.id)))).toBe("permission-denied");
    const teacher = await client({ email: "teacher@demo.test" });
    expect(await code(teacher.call("moderateComment", { commentId: r.id, decision: "approve" }))).toBe("permission-denied");
    const lead = await client({ email: "lead@demo.test" });
    await lead.call("moderateComment", { commentId: r.id, decision: "approve" });
    expect((await A.db.doc("posts/sports").get()).data().counts.comments).toBe(before + 1);
    expect((await getDoc(doc(other.db, "comments", r.id))).exists()).toBe(true);
    const notes = await A.db.collection("users/stu-1/notifications").where("kind", "==", "comment_approved").get();
    expect(notes.size).toBeGreaterThan(0);
    for (const c of [s, other, teacher, lead]) await c.close();
  });
  it("حد المعدل: 3 تعليقات في الدقيقة", async () => {
    const s = await client({ uid: "stu-2" });
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await code(s.call("submitComment", { postId: "art", body: `تعليق رقم ${i}` })));
    expect(results.slice(0, 3)).toEqual(["ok", "ok", "ok"]);
    expect(results[3]).toBe("resource-exhausted");
    await s.close();
  });
  it("الزائر لا يعلّق", async () => {
    const v = await client({});
    expect(await code(v.call("submitComment", { postId: "lab", body: "مرحبا" }))).toBe("unauthenticated");
    await v.close();
  });
});

describe("الإعجابات", () => {
  it("تبديل الإعجاب يحدث العداد من الخادم فقط", async () => {
    const s = await client({ uid: "stu-1" });
    const c0 = (await A.db.doc("posts/reading").get()).data().counts.likes;
    expect((await s.call<{ liked: boolean }>("toggleReaction", { postId: "reading" })).liked).toBe(true);
    expect((await A.db.doc("posts/reading").get()).data().counts.likes).toBe(c0 + 1);
    expect((await s.call<{ liked: boolean }>("toggleReaction", { postId: "reading" })).liked).toBe(false);
    expect((await A.db.doc("posts/reading").get()).data().counts.likes).toBe(c0);
    await s.close();
  });
});

describe("المسابقات", () => {
  it("مشاركة واحدة، ومفتاح الإجابة سري، ولا إعلان قبل الانتهاء", async () => {
    const s = await client({ uid: "stu-1" });
    expect(await code(s.call("submitCompetitionEntry", { postId: "daily", answer: "o3" }))).toBe("ok");
    expect(await code(s.call("submitCompetitionEntry", { postId: "daily", answer: "o1" }))).toBe("already-exists");
    expect(await code(getDoc(doc(s.db, "competitions", "daily")))).toBe("permission-denied");
    const entry = await getDoc(doc(s.db, "competition_entries", "daily_stu-1"));
    expect(entry.data()?.correct).toBe(true);
    expect(await code(s.call("submitCompetitionEntry", { postId: "past", answer: "o1" }))).toBe("failed-precondition");
    const lead = await client({ email: "lead@demo.test" });
    expect(await code(lead.call("announceWinners", { postId: "daily", mode: "draw" }))).toBe("failed-precondition");
    await s.close(); await lead.close();
  });
  it("المسابقة تُنشأ عبر الدالة ومفتاحها منفصل", async () => {
    const lead = await client({ email: "lead@demo.test" });
    const r = await lead.call<{ postId: string }>("saveCompetition", {
      kind: "quiz", topic: "cultural", title: "اختبار", question: "سؤال؟", options: ["أ", "ب"], answerIndex: 1,
      startsAt: Date.now() - 1000, endsAt: Date.now() + 3600_000,
    });
    const post = (await A.db.doc(`posts/${r.postId}`).get()).data();
    expect(JSON.stringify(post)).not.toContain("answerKey");
    expect((await A.db.doc(`competitions/${r.postId}`).get()).data().answerKey).toBe("o2");
    const t = await client({ email: "teacher@demo.test" });
    expect(await code(t.call("saveCompetition", { kind: "poll", title: "x", question: "y", options: ["a", "b"], startsAt: 1, endsAt: 2 }))).toBe("permission-denied");
    await lead.close(); await t.close();
  });
});

describe("إدارة الحسابات", () => {
  it("المعلم لا ينشئ حسابات ولا يستورد طلاباً", async () => {
    const t = await client({ email: "teacher@demo.test" });
    expect(await code(t.call("createStaffAccount", { email: "x@y.z", displayName: "س", role: "principal" }))).toBe("permission-denied");
    expect(await code(t.call("importStudents", { rows: [{ fullName: "طالب جديد", phone: "0551112222", grade: "1", section: "1" }] }))).toBe("permission-denied");
    await t.close();
  });
  it("المدير يستورد طلاباً ويحصل على رموز لا تُخزن نصاً", async () => {
    const p = await client({ email: "principal@demo.test" });
    const r = await p.call<{ results: { code?: string; error?: string }[] }>("importStudents", { rows: [
      { fullName: "طالب مستورد تجريبي", phone: "٠٥٥١١١٢٢٢٢", grade: "1", section: "1" },
      { fullName: "خطأ", phone: "123", grade: "9", section: "1" },
    ] });
    expect(r.results[0].code).toMatch(/^[A-Z2-9]{8}$/);
    expect(r.results[1].error).toBeTruthy();
    const all = JSON.stringify((await A.db.collection("students").where("fullName", "==", "طالب مستورد تجريبي").get()).docs[0].data());
    expect(all).not.toContain(r.results[0].code!);
    await p.close();
  });
  it("الحساب الموقوف لا يتفاعل حتى لو كان مسجلاً دخوله، ولا يستطيع الدخول مجدداً", async () => {
    const s = await client({ uid: "stu-2" }); // جلسة قائمة قبل الإيقاف
    const p = await client({ email: "principal@demo.test" });
    await p.call("setUserStatus", { uid: "stu-2", status: "suspended" });
    expect(await code(s.call("toggleReaction", { postId: "lab" }))).not.toBe("ok");
    expect(await code(client({ uid: "stu-2" }))).toBe("auth/user-disabled");
    await p.call("setUserStatus", { uid: "stu-2", status: "active" });
    await p.close(); await s.close();
  });
  it("الإجراءات الإدارية تُسجل في سجل التدقيق", async () => {
    const logs = await A.db.collection("audit_logs").where("action", "in", ["user.suspended", "students.import", "competition.create"]).get();
    expect(logs.size).toBeGreaterThanOrEqual(3);
  });
});
