import { onCall, HttpsError } from "firebase-functions/v2/https";
import { LIMITS } from "./config";
import {
  db, FieldValue, Timestamp, requireMember, requireCap, can, isStaff, rateLimit, audit, notify, assert,
  cleanText, hasLink, hasContact, blockedWords, containsBlocked, roleLabel, sha256,
} from "./util";
import { callOpts } from "./opts";

async function publishedPost(postId: unknown) {
  assert(typeof postId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(postId), "منشور غير صالح.");
  const snap = await db.doc(`posts/${postId}`).get();
  assert(snap.exists && snap.data()!.status === "published", "المنشور غير متاح.", "not-found");
  return snap;
}

/** إرسال تعليق: فلترة الروابط وبيانات التواصل والكلمات المحظورة، حد معدل، ومراجعة مسبقة للطلاب. */
export const submitComment = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  const post = await publishedPost(req.data?.postId);
  const p = post.data()!;
  assert(p.allowComments !== false, "التعليقات مغلقة على هذا المنشور.", "failed-precondition");

  const body = cleanText(req.data?.body, LIMITS.commentMax);
  const staff = isStaff(actor);
  if (!staff) {
    if (hasLink(body)) throw new HttpsError("invalid-argument", "الروابط غير مسموحة في التعليقات.");
    if (hasContact(body)) throw new HttpsError("invalid-argument", "لا تشارك أرقام الجوال أو حسابات التواصل في التعليقات.");
  }
  if (containsBlocked(body, await blockedWords())) throw new HttpsError("invalid-argument", "التعليق يحتوي كلمات غير لائقة. عدّله وأرسله مرة ثانية.");

  await rateLimit(`cmin_${actor.uid}`, 60, LIMITS.commentsPerMinute, "تمهّل شوي، أرسلت تعليقات كثيرة خلال دقيقة.");
  await rateLimit(`cday_${actor.uid}`, 86400, LIMITS.commentsPerDay, "وصلت للحد اليومي من التعليقات.");

  let parentId: string | null = null;
  if (req.data?.parentId) {
    const parent = await db.doc(`comments/${String(req.data.parentId)}`).get();
    assert(parent.exists && parent.data()!.postId === post.id && parent.data()!.status === "approved" && !parent.data()!.parentId, "لا يمكن الرد على هذا التعليق.");
    parentId = parent.id;
  }

  const settings = (await db.doc("school_settings/general").get()).data() ?? {};
  const autoApprove = (await can(actor, "comment.moderate")) || (staff && settings.staffCommentsAutoApprove !== false);
  const ref = await db.collection("comments").add({
    postId: post.id,
    parentId,
    authorId: actor.uid,
    authorName: actor.name,
    authorRole: actor.role,
    authorRoleLabel: roleLabel(actor.role),
    authorAvatar: actor.avatar ?? null,
    authorClass: actor.grade ? `${actor.grade}/${actor.section}` : null,
    body,
    status: autoApprove ? "approved" : "pending",
    createdAt: FieldValue.serverTimestamp(),
  });
  if (autoApprove) await post.ref.update({ "counts.comments": FieldValue.increment(1) });
  return { id: ref.id, status: autoApprove ? "approved" : "pending" };
});

export const moderateComment = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "comment.moderate");
  const id = String(req.data?.commentId ?? "");
  const decision = String(req.data?.decision ?? "");
  assert(["approve", "reject", "remove"].includes(decision), "قرار غير صالح.");
  const ref = db.doc(`comments/${id}`);
  const result = await db.runTransaction(async (tx) => {
    const c = await tx.get(ref);
    assert(c.exists, "التعليق غير موجود.", "not-found");
    const d = c.data()!;
    const postRef = db.doc(`posts/${d.postId}`);
    const next = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "removed";
    if (d.status === next) return d;
    if (d.status !== "approved" && next === "approved") tx.update(postRef, { "counts.comments": FieldValue.increment(1) });
    if (d.status === "approved" && next !== "approved") tx.update(postRef, { "counts.comments": FieldValue.increment(-1) });
    tx.update(ref, { status: next, moderatedBy: actor.uid, moderatedAt: FieldValue.serverTimestamp() });
    return d;
  });
  if (decision === "approve") {
    await notify(result.authorId, { kind: "comment_approved", title: "تم نشر تعليقك", body: String(result.body).slice(0, 80), link: `/p/${result.postId}` });
  }
  await audit(actor.uid, `comment.${decision}`, `comments/${id}`);
  return { ok: true };
});

export const toggleReaction = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  const post = await publishedPost(req.data?.postId);
  await rateLimit(`react_${actor.uid}`, 600, LIMITS.reactionsPer10Min, "تفاعلات كثيرة خلال وقت قصير. حاول بعد قليل.");
  const rRef = db.doc(`reactions/${post.id}_${actor.uid}`);
  const liked = await db.runTransaction(async (tx) => {
    const r = await tx.get(rRef);
    if (r.exists) {
      tx.delete(rRef);
      tx.update(post.ref, { "counts.likes": FieldValue.increment(-1) });
      return false;
    }
    tx.set(rRef, { postId: post.id, uid: actor.uid, kind: "like", createdAt: FieldValue.serverTimestamp() });
    tx.update(post.ref, { "counts.likes": FieldValue.increment(1) });
    return true;
  });
  return { liked };
});

/** عداد مشاهدات مع منع التكرار: لكل مستخدم مرة لكل منشور، وللزائر مرة يومياً لكل عنوان IP (مخزن كبصمة مشفرة). */
export const recordView = onCall(callOpts, async (req) => {
  const post = await publishedPost(req.data?.postId);
  const day = new Date().toISOString().slice(0, 10);
  const who = req.auth ? `u:${req.auth.uid}` : `ip:${sha256((req.rawRequest.ip ?? "") + day)}`;
  const vRef = db.doc(`post_views/${sha256(post.id + who).slice(0, 40)}`);
  await db.runTransaction(async (tx) => {
    const v = await tx.get(vRef);
    if (v.exists) return;
    tx.set(vRef, { postId: post.id, expireAt: Timestamp.fromMillis(Date.now() + (req.auth ? 365 : 1) * 86400_000) });
    tx.update(post.ref, { "counts.views": FieldValue.increment(1) });
  });
  return { ok: true };
});

export const reportContent = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  const targetType = String(req.data?.targetType ?? "");
  const targetId = String(req.data?.targetId ?? "");
  assert(["post", "comment"].includes(targetType) && /^[A-Za-z0-9_-]{1,64}$/.test(targetId), "بلاغ غير صالح.");
  const reason = String(req.data?.reason ?? "");
  assert(["inappropriate", "bullying", "privacy", "spam", "other"].includes(reason), "اختر سبب البلاغ.");
  const note = typeof req.data?.note === "string" ? req.data.note.slice(0, 300) : "";
  const target = await db.doc(`${targetType === "post" ? "posts" : "comments"}/${targetId}`).get();
  assert(target.exists, "المحتوى غير موجود.", "not-found");
  await rateLimit(`report_${actor.uid}`, 86400, LIMITS.reportsPerDay);
  await db.doc(`reports/${targetType}_${targetId}_${actor.uid}`).set({
    targetType, targetId, postId: targetType === "post" ? targetId : target.data()!.postId,
    excerpt: String(target.data()!.body ?? target.data()!.title ?? "").slice(0, 160),
    reason, note, reporterId: actor.uid, status: "open", createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});
