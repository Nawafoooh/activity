import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import {
  doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, serverTimestamp, Timestamp, deleteDoc,
  writeBatch, increment, Bytes, type Firestore,
} from "firebase/firestore";

/**
 * على الخطة المجانية لا توجد دوال خادم، فقواعد Firestore هي الخادم.
 * هذه الاختبارات تغطي كل مسار كانت تحميه الدوال سابقاً.
 */
let env: RulesTestEnvironment;
const ROLE: Record<string, string> = { t1: "teacher", lead: "activity_lead", p: "principal", admin: "sysadmin", stu: "student", stu2: "student", sus: "student" };
const LABEL: Record<string, string> = { teacher: "معلم", activity_lead: "رائد النشاط", principal: "مدير المدرسة", sysadmin: "مدير النظام", student: "طالب" };
const STUDENT_EMAIL = (u: string) => `${u}@students.almunthir.invalid`;
const as = (uid: string, token: Record<string, unknown> = {}) => env.authenticatedContext(uid, token).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const hash = (code: string) => createHash("sha256").update(`invite:${code}`).digest("hex");
const ago = (s: number) => Timestamp.fromMillis(Date.now() - s * 1000);
const later = (s: number) => Timestamp.fromMillis(Date.now() + s * 1000);

const post = (authorId: string, over: Record<string, unknown> = {}) => ({
  type: "news", title: "خبر تجريبي", body: "نص", status: "pending", visibility: "public",
  publishAt: Timestamp.now(), media: [], authorId, authorName: `name-${authorId}`,
  authorRole: ROLE[authorId] ?? "teacher", authorRoleLabel: LABEL[ROLE[authorId] ?? "teacher"],
  counts: { likes: 0, comments: 0, views: 0 }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
const comp = (over: Record<string, unknown> = {}) => ({
  kind: "quiz", topic: "general", question: "ما عاصمة المملكة؟",
  options: [{ id: "o1", label: "الرياض" }, { id: "o2", label: "جدة" }],
  startsAt: ago(3600), endsAt: later(3600), daily: false, entriesCount: 0, tally: null, winners: [], announced: false, ...over,
});

/** دفعة مع سجل تدقيق باسم المنفذ */
function audited(db: Firestore, uid: string, action: string, target: string) {
  const b = writeBatch(db);
  const a = doc(collection(db, "audit_logs"));
  b.set(a, { actorUid: uid, action, target, at: serverTimestamp() });
  return { b, auditRef: a.id };
}
const rateComment = (db: Firestore, uid: string, n = 1) =>
  [doc(db, `rate/${uid}`), { cAt: serverTimestamp(), cDay: Math.floor(Date.now() / 86400000), cN: n }] as const;
const rateReact = (db: Firestore, uid: string, n = 1) =>
  [doc(db, `rate/${uid}`), { rAt: serverTimestamp(), rDay: Math.floor(Date.now() / 86400000), rN: n }] as const;

function comment(uid: string, over: Record<string, unknown> = {}) {
  const r = ROLE[uid];
  return {
    postId: "pub", parentId: null, authorId: uid, authorName: `name-${uid}`, authorRole: r, authorRoleLabel: LABEL[r],
    authorClass: r === "student" ? "2/3" : null, authorAvatar: "a1", body: "تعليق جميل", status: "pending",
    createdAt: serverTimestamp(), ...over,
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-almunthir",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "school_settings/permissions"), { roles: { teacher: ["post.create"], activity_lead: ["post.create", "post.publish", "comment.moderate", "competition.manage"] } });
    await setDoc(doc(db, "school_settings/general"), { preModeration: true, requireGuardianConsent: true, staffCommentsAutoApprove: true });
    await setDoc(doc(db, "school_settings/moderation"), { blockedWords: ["كلمةسيئة"] });
    for (const u of Object.keys(ROLE)) {
      await setDoc(doc(db, `users/${u}`), {
        displayName: `name-${u}`, role: ROLE[u], status: u === "sus" ? "suspended" : "active", avatar: "a1", bio: "", badges: [],
        ...(ROLE[u] === "student" ? { grade: "2", section: "3" } : {}),
      });
    }
    await setDoc(doc(db, "posts/pub"), post("t1", { status: "published" }));
    await setDoc(doc(db, "posts/mem"), post("t1", { status: "published", visibility: "members" }));
    await setDoc(doc(db, "posts/pend"), post("t1", { status: "pending" }));
    await setDoc(doc(db, "posts/sched"), post("lead", { status: "scheduled", publishAt: ago(60) }));
    await setDoc(doc(db, "posts/future"), post("lead", { status: "scheduled", publishAt: later(3600) }));
    await setDoc(doc(db, "posts/quiz"), post("lead", { type: "competition", status: "published", competition: comp() }));
    await setDoc(doc(db, "posts/poll"), post("lead", { type: "competition", status: "published", competition: comp({ kind: "poll", tally: { o1: 0, o2: 0 } }) }));
    await setDoc(doc(db, "posts/ended"), post("lead", { type: "competition", status: "published", competition: comp({ startsAt: ago(7200), endsAt: ago(60) }) }));
    await setDoc(doc(db, "competitions/quiz"), { answerKey: "o1" });
    await setDoc(doc(db, "comments/c1"), comment("stu2", { status: "approved" }));
    await setDoc(doc(db, "comments/c2"), comment("stu2", { status: "pending" }));
    await setDoc(doc(db, "students/s1"), { fullName: "طالب مسجل جديد", grade: "1", section: "2", username: "abc234", codeHash: hash("CODE2345"), guardianConsent: true, active: true, claimedBy: null, claimedAt: null, claimProof: null });
    await setDoc(doc(db, "students/s2"), { fullName: "طالب بلا موافقة", grade: "1", section: "2", username: "xyz789", codeHash: hash("CODE6789"), guardianConsent: false, active: true, claimedBy: null, claimedAt: null, claimProof: null });
    await setDoc(doc(db, "usernames/abc234"), { studentId: "s1" });
  });
});

function claimBatch(db: Firestore, uid: string, sid: string, code: string, over: Record<string, unknown> = {}) {
  const b = writeBatch(db);
  b.update(doc(db, `students/${sid}`), { claimedBy: uid, claimedAt: serverTimestamp(), claimProof: code });
  b.set(doc(db, `users/${uid}`), {
    displayName: "طالب مسجل جديد", role: "student", grade: "1", section: "2", studentId: sid, avatar: "a1", bio: "", badges: [],
    status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  return b;
}

describe("الزوار", () => {
  it("يقرأ المحتوى العام فقط", async () => {
    await assertSucceeds(getDoc(doc(anon(), "posts/pub")));
    await assertFails(getDoc(doc(anon(), "posts/mem")));
    await assertFails(getDoc(doc(anon(), "posts/pend")));
    await assertSucceeds(getDocs(query(collection(anon(), "posts"), where("status", "==", "published"), where("visibility", "==", "public"))));
    await assertFails(getDocs(query(collection(anon(), "posts"), where("status", "==", "published"))));
  });
  it("لا يقرأ التعليقات ولا ملفات الأعضاء ولا يتفاعل", async () => {
    await assertFails(getDoc(doc(anon(), "comments/c1")));
    await assertFails(getDoc(doc(anon(), "users/stu")));
    await assertFails(setDoc(doc(anon(), "comments/x"), comment("stu")));
  });
});

describe("تفعيل حساب الطالب (اسم دخول + رمز من الإدارة)", () => {
  const tok = { email: STUDENT_EMAIL("abc234") };
  it("ينجح بالرمز الصحيح وتؤخذ البيانات من السجل المعتمد", async () => {
    await assertSucceeds(claimBatch(as("new", tok), "new", "s1", "CODE2345").commit());
  });
  it("يفشل برمز خاطئ", async () => {
    await assertFails(claimBatch(as("new", tok), "new", "s1", "WRONG234").commit());
  });
  it("يفشل لحساب دخول لا يطابق اسم الطالب", async () => {
    await assertFails(claimBatch(as("new", { email: STUDENT_EMAIL("other1") }), "new", "s1", "CODE2345").commit());
  });
  it("لا يمكن تغيير الاسم أو الصف أو منح دور أعلى", async () => {
    await assertFails(claimBatch(as("new", tok), "new", "s1", "CODE2345", { displayName: "اسم آخر" }).commit());
    await assertFails(claimBatch(as("new", tok), "new", "s1", "CODE2345", { role: "teacher" }).commit());
    await assertFails(claimBatch(as("new", tok), "new", "s1", "CODE2345", { section: "9" }).commit());
  });
  it("لا يُفعَّل السجل مرتين", async () => {
    await assertSucceeds(claimBatch(as("new", tok), "new", "s1", "CODE2345").commit());
    await assertFails(claimBatch(as("new2", tok), "new2", "s1", "CODE2345").commit());
  });
  it("ينتظر موافقة ولي الأمر إن كانت مطلوبة", async () => {
    await assertFails(claimBatch(as("new", { email: STUDENT_EMAIL("xyz789") }), "new", "s2", "CODE6789").commit());
  });
  it("اسم الدخول يُقرأ بعينه فقط ولا يمكن سرد الأسماء", async () => {
    await assertSucceeds(getDoc(doc(anon(), "usernames/abc234")));
    await assertFails(getDocs(collection(anon(), "usernames")));
  });
  it("سجل الطلاب لا يقرؤه المعلم", async () => {
    await assertFails(getDoc(doc(as("t1"), "students/s1")));
    await assertSucceeds(getDoc(doc(as("p"), "students/s1")));
  });
});

describe("الملف الشخصي والصلاحيات", () => {
  it("المستخدم يعدل صورته ونبذته فقط ولا يرفع دوره", async () => {
    await assertSucceeds(updateDoc(doc(as("stu"), "users/stu"), { avatar: "a3", bio: "مرحبا", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("stu"), "users/stu"), { role: "principal" }));
    await assertFails(updateDoc(doc(as("sus"), "users/sus"), { status: "active", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("sus"), "users/sus"), { avatar: "a2", updatedAt: serverTimestamp() }));
  });
  it("المدير ينشئ حساب معلم مع سجل تدقيق، والمعلم لا يستطيع", async () => {
    const db = as("p");
    const { b, auditRef } = audited(db, "p", "staff.create", "users/newT");
    b.set(doc(db, "users/newT"), { displayName: "معلم جديد", role: "teacher", title: "", avatar: "a1", bio: "", badges: [], status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef });
    await assertSucceeds(b.commit());

    const tdb = as("t1");
    const x = audited(tdb, "t1", "staff.create", "users/newX");
    x.b.set(doc(tdb, "users/newX"), { displayName: "معلم جديد", role: "teacher", title: "", avatar: "a1", bio: "", badges: [], status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef: x.auditRef });
    await assertFails(x.b.commit());
  });
  it("بدون سجل تدقيق لا يُنشأ الحساب، والمدير لا يعيّن مدير نظام", async () => {
    await assertFails(setDoc(doc(as("p"), "users/newT"), { displayName: "معلم جديد", role: "teacher", title: "", avatar: "a1", bio: "", badges: [], status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef: "none" }));
    const db = as("p");
    const { b, auditRef } = audited(db, "p", "staff.create", "users/newS");
    b.set(doc(db, "users/newS"), { displayName: "مشرف جديد", role: "sysadmin", title: "", avatar: "a1", bio: "", badges: [], status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef });
    await assertFails(b.commit());
  });
  it("لا يمكن تحويل طالب إلى منسوب", async () => {
    const db = as("p");
    const { b, auditRef } = audited(db, "p", "user.role", "users/stu");
    b.update(doc(db, "users/stu"), { role: "teacher", updatedAt: serverTimestamp(), auditRef });
    await assertFails(b.commit());
  });
  it("سجل التدقيق لا يُزوَّر ولا يُعدَّل ولا يقرؤه الطلاب", async () => {
    await assertFails(setDoc(doc(as("t1"), "audit_logs/x"), { actorUid: "p", action: "fake.action", target: "x", at: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as("t1"), "audit_logs/y"), { actorUid: "t1", action: "post.create", target: "posts/x", at: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("t1"), "audit_logs/y"), { action: "changed" }));
    await assertFails(deleteDoc(doc(as("p"), "audit_logs/y")));
    await assertFails(getDoc(doc(as("stu"), "audit_logs/y")));
  });
});

describe("الإيقاف", () => {
  it("المدير يوقف طالباً مع تدقيق، والموقوف لا يعلّق ولا يعجب", async () => {
    const db = as("p");
    const { b, auditRef } = audited(db, "p", "user.suspended", "users/stu");
    b.update(doc(db, "users/stu"), { status: "suspended", updatedAt: serverTimestamp(), auditRef });
    await assertSucceeds(b.commit());

    const s = as("sus");
    const c = writeBatch(s);
    c.set(doc(s, "comments/x"), comment("sus"));
    c.set(...rateComment(s, "sus"));
    await assertFails(c.commit());
    await assertFails(getDoc(doc(s, "posts/mem")));
  });
  it("المعلم لا يوقف أحداً", async () => {
    const db = as("t1");
    const { b, auditRef } = audited(db, "t1", "user.suspended", "users/stu");
    b.update(doc(db, "users/stu"), { status: "suspended", updatedAt: serverTimestamp(), auditRef });
    await assertFails(b.commit());
  });
});

describe("المنشورات", () => {
  it("المعلم يرسل للمراجعة ولا ينشر مباشرة", async () => {
    await assertSucceeds(setDoc(doc(as("t1"), "posts/n1"), post("t1")));
    await assertFails(setDoc(doc(as("t1"), "posts/n2"), post("t1", { status: "published" })));
    await assertSucceeds(setDoc(doc(as("lead"), "posts/n3"), post("lead", { status: "published" })));
  });
  it("لا انتحال لاسم أو صفة، والمسمى الرسمي مقبول", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "users/t1"), { title: "معلم العلوم" }));
    await assertSucceeds(setDoc(doc(as("t1"), "posts/n0"), post("t1", { authorRoleLabel: "معلم العلوم" })));
    await assertFails(setDoc(doc(as("t1"), "posts/n9"), post("t1", { authorRoleLabel: "مدير المدرسة" })));
    await assertFails(setDoc(doc(as("t1"), "posts/n1"), post("t1", { authorName: "مدير المدرسة" })));
    await assertFails(setDoc(doc(as("t1"), "posts/n1"), post("t1", { authorRole: "principal", authorRoleLabel: "مدير المدرسة" })));
    await assertFails(setDoc(doc(as("t1"), "posts/n1"), post("t1", { authorRoleLabel: "مدير المدرسة" })));
  });
  it("لا عدادات مزيفة عند الإنشاء ولا طالب ينشر", async () => {
    await assertFails(setDoc(doc(as("t1"), "posts/n1"), post("t1", { counts: { likes: 99, comments: 0, views: 0 } })));
    await assertFails(setDoc(doc(as("stu"), "posts/n1"), post("stu")));
  });
  it("المعلم يعدّل منشوره المعلّق بمحتوى كامل، ولا يعدّل منشور غيره", async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), "posts/tdraft"), post("t1", { type: "article", blocks: [{ t: "p", text: "أ" }] }));
    });
    const blocks = Array.from({ length: 60 }, (_, i) => ({ t: "p", text: `فقرة ${i}` }));
    await assertSucceeds(updateDoc(doc(as("t1"), "posts/tdraft"), { title: "مقال معدّل", body: "نص طويل", blocks, excerpt: "ملخص", readMinutes: 3, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("t1"), "posts/tdraft"), { status: "published", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("stu"), "posts/tdraft"), { title: "عبث", updatedAt: serverTimestamp() }));
  });
  it("الاعتماد يتطلب سجل تدقيق", async () => {
    await assertFails(updateDoc(doc(as("lead"), "posts/pend"), { status: "published", updatedAt: serverTimestamp() }));
    const db = as("lead");
    const { b, auditRef } = audited(db, "lead", "post.publish", "posts/pend");
    b.update(doc(db, "posts/pend"), { status: "published", reviewedBy: "lead", updatedAt: serverTimestamp(), auditRef });
    await assertSucceeds(b.commit());
  });
  it("المجدول: لا يُقرأ قبل موعده، وأي عضو ينشره بعد حلوله فقط", async () => {
    await assertFails(getDoc(doc(as("stu"), "posts/sched")));
    await assertSucceeds(updateDoc(doc(as("stu"), "posts/sched"), { status: "published" }));
    await assertFails(updateDoc(doc(as("stu"), "posts/future"), { status: "published" }));
    await assertFails(updateDoc(doc(as("stu"), "posts/pend"), { status: "published" }));
  });
});

describe("التعليقات", () => {
  const send = (uid: string, over: Record<string, unknown> = {}, id = "x") => {
    const db = as(uid);
    const b = writeBatch(db);
    b.set(doc(db, `comments/${id}`), comment(uid, over));
    b.set(...rateComment(db, uid));
    return b.commit();
  };
  it("الطالب يعلّق بانتظار المراجعة", async () => {
    await assertSucceeds(send("stu"));
    await assertSucceeds(getDoc(doc(as("stu"), "comments/x")));
    await assertFails(getDoc(doc(as("stu"), "comments/c2")));
  });
  it("الطالب لا يعتمد تعليقه بنفسه", async () => {
    await assertFails(send("stu", { status: "approved" }));
  });
  it("يمنع الروابط وأرقام الجوال والحسابات والكلمات المحظورة", async () => {
    await assertFails(send("stu", { body: "شوفوا example.com" }));
    await assertFails(send("stu", { body: "كلموني ٠٥٥ ١٢٣ ٤٥٦٧" }));
    await assertFails(send("stu", { body: "تابعوني @my_account" }));
    await assertFails(send("stu", { body: "هذي كلمةسيئة" }));
  });
  it("لا تعليق بلا تحديث حد المعدل، ولا تعليقين خلال 15 ثانية", async () => {
    await assertFails(setDoc(doc(as("stu"), "comments/x"), comment("stu")));
    await assertSucceeds(send("stu"));
    const db = as("stu");
    const b = writeBatch(db);
    b.set(doc(db, "comments/y"), comment("stu"));
    b.set(...rateComment(db, "stu", 2));
    await assertFails(b.commit());
  });
  it("لا تعليق باسم شخص آخر أو على منشور غير منشور", async () => {
    await assertFails(send("stu", { authorName: "name-p" }));
    await assertFails(send("stu", { postId: "pend" }));
  });
  it("الاعتماد يزيد العداد واحداً مع تدقيق، والعبث بالعداد مرفوض", async () => {
    const approve = (delta: number) => {
      const db = as("lead");
      const { b, auditRef } = audited(db, "lead", "comment.approve", "comments/c2");
      b.update(doc(db, "comments/c2"), { status: "approved", moderatedBy: "lead", moderatedAt: serverTimestamp(), auditRef });
      b.update(doc(db, "posts/pub"), { "counts.comments": increment(delta), lastCommentId: "c2" });
      return b.commit();
    };
    await assertFails(approve(5));
    await assertSucceeds(approve(1));
    await assertFails(updateDoc(doc(as("stu"), "posts/pub"), { "counts.comments": increment(1), lastCommentId: "c1" }));
  });
  it("المعلم لا يراجع التعليقات", async () => {
    const db = as("t1");
    const { b, auditRef } = audited(db, "t1", "comment.approve", "comments/c2");
    b.update(doc(db, "comments/c2"), { status: "approved", moderatedBy: "t1", moderatedAt: serverTimestamp(), auditRef });
    await assertFails(b.commit());
  });
});

describe("الإعجابات والمشاهدات", () => {
  const like = (uid: string, delta: number, n = 1) => {
    const db = as(uid);
    const b = writeBatch(db);
    if (delta > 0) b.set(doc(db, `reactions/pub_${uid}`), { postId: "pub", uid, createdAt: serverTimestamp() });
    else b.delete(doc(db, `reactions/pub_${uid}`));
    b.update(doc(db, "posts/pub"), { "counts.likes": increment(delta) });
    b.set(...rateReact(db, uid, n));
    return b.commit();
  };
  it("إعجاب واحد يزيد العداد واحداً، ولا تضخيم", async () => {
    await assertFails(like("stu", 5));
    await assertSucceeds(like("stu", 1));
    await new Promise((r) => setTimeout(r, 1100));
    await assertFails(like("stu", 1, 2));
  });
  it("إلغاء الإعجاب ينقص واحداً", async () => {
    await assertSucceeds(like("stu", 1));
    await new Promise((r) => setTimeout(r, 1100));
    await assertSucceeds(like("stu", -1, 2));
  });
  it("مشاهدة واحدة لكل عضو", async () => {
    const view = () => {
      const db = as("stu");
      const b = writeBatch(db);
      b.set(doc(db, "post_views/pub_stu"), { postId: "pub", uid: "stu", at: serverTimestamp() });
      b.update(doc(db, "posts/pub"), { "counts.views": increment(1) });
      return b.commit();
    };
    await assertSucceeds(view());
    await assertFails(view());
  });
});

describe("المسابقات", () => {
  const enter = (uid: string, postId: string, answer: string, over: Record<string, unknown> = {}) => {
    const db = as(uid);
    const b = writeBatch(db);
    b.set(doc(db, `competition_entries/${postId}_${uid}`), { postId, uid, name: `name-${uid}`, role: ROLE[uid], className: "2/3", answer, createdAt: serverTimestamp() });
    b.update(doc(db, `posts/${postId}`), { "competition.entriesCount": increment(1), ...over });
    return b.commit();
  };
  it("الطالب لا يرى مفتاح الإجابة", async () => {
    await assertFails(getDoc(doc(as("stu"), "competitions/quiz")));
    await assertSucceeds(getDoc(doc(as("lead"), "competitions/quiz")));
  });
  it("مشاركة واحدة داخل الوقت", async () => {
    await assertSucceeds(enter("stu", "quiz", "o2"));
    await assertFails(enter("stu", "quiz", "o1"));
    await assertFails(enter("stu2", "quiz", "o9"));
    await assertFails(enter("stu2", "ended", "o1"));
  });
  it("التصويت يزيد الخيار المختار فقط", async () => {
    await assertFails(enter("stu", "poll", "o1", { "competition.tally.o2": increment(1) }));
    await assertSucceeds(enter("stu", "poll", "o1", { "competition.tally.o1": increment(1) }));
  });
  it("إعلان النتائج بعد الانتهاء فقط ومع تدقيق", async () => {
    const announce = (postId: string) => {
      const db = as("lead");
      const { b, auditRef } = audited(db, "lead", "competition.announce", `posts/${postId}`);
      b.update(doc(db, `posts/${postId}`), { "competition.winners": [{ uid: "stu", name: "name-stu", className: "2/3" }], "competition.announced": true, "competition.revealedAnswer": "o1", updatedAt: serverTimestamp(), auditRef });
      return b.commit();
    };
    await assertFails(announce("quiz"));
    await assertSucceeds(announce("ended"));
  });
  it("المعلم لا ينشئ مسابقة ورائد النشاط ينشئها", async () => {
    await assertFails(setDoc(doc(as("t1"), "posts/c9"), post("t1", { type: "competition", status: "published", competition: comp() })));
    await assertSucceeds(setDoc(doc(as("lead"), "posts/c9"), post("lead", { type: "competition", status: "published", competition: comp() })));
  });
  it("مدير المسابقات يعدّل عنوان مسابقته ومواعيدها قبل المشاركات وبعدها، ولا يغيّر الخيارات بعدها", async () => {
    const edit = (uid: string, over: Record<string, unknown> = {}) => {
      const db = as(uid);
      return updateDoc(doc(db, "posts/quiz"), { title: "عنوان جديد", updatedAt: serverTimestamp(), "competition.endsAt": later(7200), ...over });
    };
    await assertSucceeds(edit("lead"));
    await assertFails(edit("t1"));
    await assertSucceeds(enter("stu", "quiz", "o1"));
    await assertSucceeds(edit("lead", { title: "بعد المشاركات" }));
    await assertFails(edit("lead", { "competition.options": [{ id: "o1", label: "مكة" }, { id: "o2", label: "جدة" }] }));
  });
  it("مدير المسابقات يحذف المسابقة ثم مشاركاتها، والمعلم والطالب لا يحذفان", async () => {
    await assertSucceeds(enter("stu", "quiz", "o1"));
    await assertFails(deleteDoc(doc(as("t1"), "posts/quiz")));
    await assertFails(deleteDoc(doc(as("stu"), "posts/quiz")));
    // لا تُحذف مشاركة من مسابقة قائمة (حتى لا يختل العداد)
    await assertFails(deleteDoc(doc(as("lead"), "competition_entries/quiz_stu")));
    await assertFails(deleteDoc(doc(as("stu"), "competition_entries/quiz_stu")));
    const db = as("lead");
    const b = writeBatch(db);
    b.delete(doc(db, "posts/quiz")); b.delete(doc(db, "competitions/quiz"));
    await assertSucceeds(b.commit());
    await assertFails(deleteDoc(doc(as("stu"), "competition_entries/quiz_stu")));
    await assertSucceeds(deleteDoc(doc(as("lead"), "competition_entries/quiz_stu")));
  });
});

describe("الوسائط والبلاغات", () => {
  const media = (uid: string, over: Record<string, unknown> = {}) => ({
    bin: Bytes.fromUint8Array(new Uint8Array(2048)), mime: "image/webp", w: 100, h: 80, ownerId: uid, visibility: "members", createdAt: serverTimestamp(), ...over,
  });
  it("الطاقم يرفع صوراً بحجم محدود، والطالب لا يرفع", async () => {
    await assertSucceeds(setDoc(doc(as("t1"), "media/m1"), media("t1")));
    await assertFails(setDoc(doc(as("stu"), "media/m2"), media("stu")));
    await assertFails(setDoc(doc(as("t1"), "media/m3"), media("t1", { bin: Bytes.fromUint8Array(new Uint8Array(960000)) })));
    await assertFails(setDoc(doc(as("t1"), "media/m4"), media("t1", { mime: "image/svg+xml" })));
  });
  it("صور الأعضاء لا يراها الزائر", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "media/m1"), media("t1")));
    await assertFails(getDoc(doc(anon(), "media/m1")));
    await assertSucceeds(getDoc(doc(as("stu"), "media/m1")));
  });
  it("بلاغ واحد لكل عضو ومحتوى", async () => {
    const r = { targetType: "comment", targetId: "c1", postId: "pub", excerpt: "x", reason: "bullying", note: "", reporterId: "stu", status: "open", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as("stu"), "reports/comment_c1_stu"), r));
    await assertFails(setDoc(doc(as("stu"), "reports/comment_c1_stu"), r));
    await assertFails(setDoc(doc(as("stu"), "reports/comment_c1_x"), r));
  });
});
