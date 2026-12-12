import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, serverTimestamp, Timestamp, deleteDoc, addDoc } from "firebase/firestore";

let env: RulesTestEnvironment;
const ROLE_OF: Record<string, string> = { t1: "teacher", t2: "teacher", lead: "activity_lead", p: "principal", stu: "student" };
const as = (uid: string, role?: string, extra: Record<string, unknown> = {}) =>
  env.authenticatedContext(uid, role ? { role, ...extra } : extra).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const post = (authorId: string, over: Record<string, unknown> = {}) => ({
  type: "news", title: "خبر تجريبي", body: "نص", status: "pending", visibility: "public",
  publishAt: Timestamp.now(), media: [], authorId, authorName: `name-${authorId}`, authorRole: ROLE_OF[authorId] ?? "teacher", authorRoleLabel: "معلم", counts: { likes: 0, comments: 0, views: 0 },
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});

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
    await setDoc(doc(db, "posts/pub"), post("t1", { status: "published" }));
    await setDoc(doc(db, "posts/mem"), post("t1", { status: "published", visibility: "members" }));
    await setDoc(doc(db, "posts/pend"), post("t1", { status: "pending" }));
    await setDoc(doc(db, "students/s1"), { fullName: "طالب", phone: "+966500000000", codeHash: "x", claimedBy: null });
    await setDoc(doc(db, "users/stu"), { displayName: "طالب", role: "student", status: "active" });
    for (const u of ["t1", "t2", "lead", "p"]) await setDoc(doc(db, `users/${u}`), { displayName: `name-${u}`, role: ROLE_OF[u], status: "active" });
    await setDoc(doc(db, "comments/c1"), { postId: "pub", authorId: "stu", status: "approved", body: "x" });
    await setDoc(doc(db, "comments/c2"), { postId: "pub", authorId: "other", status: "pending", body: "x" });
    await setDoc(doc(db, "competitions/comp1"), { answerKey: "o1" });
  });
});

describe("المنشورات", () => {
  it("الزائر يقرأ المنشور العام المنشور فقط", async () => {
    await assertSucceeds(getDoc(doc(anon(), "posts/pub")));
    await assertFails(getDoc(doc(anon(), "posts/mem")));
    await assertFails(getDoc(doc(anon(), "posts/pend")));
  });
  it("استعلام الزائر يجب أن يقيّد بالعام والمنشور", async () => {
    await assertSucceeds(getDocs(query(collection(anon(), "posts"), where("status", "==", "published"), where("visibility", "==", "public"))));
    await assertFails(getDocs(query(collection(anon(), "posts"), where("status", "==", "published"))));
  });
  it("الطالب يقرأ منشورات الأعضاء ولا يقرأ المعلّق", async () => {
    await assertSucceeds(getDoc(doc(as("stu", "student"), "posts/mem")));
    await assertFails(getDoc(doc(as("stu", "student"), "posts/pend")));
  });
  it("الحساب الموقوف يعامل كزائر", async () => {
    await assertFails(getDoc(doc(as("stu", "student", { suspended: true }), "posts/mem")));
  });
  it("الطالب لا ينشئ منشورات", async () => {
    await assertFails(setDoc(doc(as("stu", "student"), "posts/x"), post("stu")));
  });
  it("المعلم يرسل للمراجعة ولا ينشر مباشرة", async () => {
    await assertSucceeds(setDoc(doc(as("t1", "teacher"), "posts/x"), post("t1")));
    await assertFails(setDoc(doc(as("t1", "teacher"), "posts/y"), post("t1", { status: "published" })));
  });
  it("لا يمكن انتحال اسم أو صفة", async () => {
    await assertFails(setDoc(doc(as("t1", "teacher"), "posts/x"), post("t1", { authorName: "خالد المطيري" })));
    await assertFails(setDoc(doc(as("t1", "teacher"), "posts/x"), post("t1", { authorRole: "principal" })));
  });
  it("لا يمكن انتحال كاتب آخر أو تزوير العدادات", async () => {
    await assertFails(setDoc(doc(as("t1", "teacher"), "posts/x"), post("t2")));
    await assertFails(setDoc(doc(as("t1", "teacher"), "posts/x"), post("t1", { counts: { likes: 99, comments: 0, views: 0 } })));
  });
  it("رائد النشاط ينشر ويعتمد، ولا يعدّل العدادات", async () => {
    const db = as("lead", "activity_lead");
    await assertSucceeds(setDoc(doc(db, "posts/x"), post("lead", { status: "published" })));
    await assertSucceeds(updateDoc(doc(db, "posts/pend"), { status: "published", reviewedBy: "lead", reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "posts/pub"), { "counts.likes": 500, updatedAt: serverTimestamp() }));
  });
  it("لا يمكن إنشاء منشور مسابقة من الواجهة", async () => {
    await assertFails(setDoc(doc(as("lead", "activity_lead"), "posts/x"), post("lead", { type: "competition", status: "published" })));
  });
  it("المعلم بلا صلاحية لا يعتمد منشور غيره", async () => {
    await assertFails(updateDoc(doc(as("t2", "teacher"), "posts/pend"), { status: "published", updatedAt: serverTimestamp() }));
  });
  it("المدير يحذف أي منشور", async () => {
    await assertSucceeds(deleteDoc(doc(as("p", "principal"), "posts/pub")));
  });
});

describe("التعليقات والتفاعلات", () => {
  it("لا يكتب أحد التعليقات مباشرة", async () => {
    await assertFails(addDoc(collection(as("stu", "student"), "comments"), { postId: "pub", authorId: "stu", status: "approved", body: "x" }));
    await assertFails(setDoc(doc(as("p", "principal"), "reactions/pub_p"), { uid: "p" }));
  });
  it("الزائر لا يقرأ التعليقات (حماية أسماء الطلاب)", async () => {
    await assertFails(getDoc(doc(anon(), "comments/c1")));
  });
  it("العضو يقرأ المعتمد فقط، والمشرف يقرأ المعلّق", async () => {
    await assertSucceeds(getDoc(doc(as("stu", "student"), "comments/c1")));
    await assertFails(getDoc(doc(as("stu", "student"), "comments/c2")));
    await assertSucceeds(getDoc(doc(as("lead", "activity_lead"), "comments/c2")));
  });
});

describe("الخصوصية", () => {
  it("سجل الطلاب وأرقامهم لا تُقرأ إلا بصلاحية إدارة المستخدمين", async () => {
    await assertFails(getDoc(doc(as("stu", "student"), "students/s1")));
    await assertFails(getDoc(doc(as("t1", "teacher"), "students/s1")));
    await assertSucceeds(getDoc(doc(as("p", "principal"), "students/s1")));
  });
  it("مفاتيح إجابات المسابقات سرية", async () => {
    await assertFails(getDoc(doc(as("stu", "student"), "competitions/comp1")));
    await assertFails(getDoc(doc(anon(), "competitions/comp1")));
  });
  it("الطالب لا يغيّر دوره أو حالته", async () => {
    await assertFails(updateDoc(doc(as("stu", "student"), "users/stu"), { role: "principal", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as("stu", "student"), "users/stu"), { avatar: "a3", updatedAt: serverTimestamp() }));
  });
  it("الزائر لا يقرأ ملفات المستخدمين", async () => {
    await assertFails(getDoc(doc(anon(), "users/stu")));
  });
  it("الإعدادات للإدارة العليا", async () => {
    await assertFails(setDoc(doc(as("lead", "activity_lead"), "school_settings/permissions"), { roles: {} }));
    await assertSucceeds(setDoc(doc(as("p", "sysadmin"), "school_settings/general"), { preModeration: true }));
  });
  it("سجل التدقيق لا يُكتب من الواجهة", async () => {
    await assertFails(addDoc(collection(as("p", "principal"), "audit_logs"), { action: "x" }));
  });
});
