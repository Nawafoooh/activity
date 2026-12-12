import { onSchedule } from "firebase-functions/v2/scheduler";
import { onRequest, onCall } from "firebase-functions/v2/https";
import { onDocumentWrittenWithAuthContext } from "firebase-functions/v2/firestore";
import { getStorage } from "firebase-admin/storage";
import { REGION, FIRESTORE_REGION } from "./config";
import { db, FieldValue, Timestamp, audit, requireMember, assert } from "./util";
import { callOpts } from "./opts";

/** نشر المنشورات المجدولة عند حلول موعدها. */
export const publishScheduled = onSchedule({ region: REGION, schedule: "every 5 minutes", timeZone: "Asia/Riyadh" }, async () => {
  const due = await db.collection("posts").where("status", "==", "scheduled").where("publishAt", "<=", Timestamp.now()).limit(200).get();
  const batch = db.batch();
  due.docs.forEach((d) => batch.update(d.ref, { status: "published", updatedAt: FieldValue.serverTimestamp() }));
  if (!due.empty) await batch.commit();
});

/** سجل تدقيق لكل تغيير في المنشورات والإعدادات والتميز، مع هوية المنفذ من سياق المصادقة. */
const auditTrigger = (path: string) =>
  onDocumentWrittenWithAuthContext({ region: FIRESTORE_REGION, document: path }, async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (event.authType === "system" || event.authType === "unknown") return; // تغييرات الدوال تُسجّل في موضعها
    const action = !before ? "create" : !after ? "delete" : "update";
    const changed = before && after ? Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k])) : [];
    await audit(event.authId ?? null, `${path.split("/")[0]}.${action}`, event.document, {
      status: after?.status ?? before?.status ?? null, title: after?.title ?? before?.title ?? null, changed,
    });
  });
export const auditPosts = auditTrigger("posts/{id}");
export const auditSettings = auditTrigger("school_settings/{id}");
export const auditAchievements = auditTrigger("achievements/{id}");
export const auditCategories = auditTrigger("categories/{id}");

/** رابط مؤقت (10 دقائق) لملف خاص، للمستخدم المسجل فقط. */
export const getPrivateMediaUrl = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  const path = String(req.data?.path ?? "");
  assert(/^private\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(path), "مسار غير صالح.");
  const [url] = await getStorage().bucket().file(path).getSignedUrl({ action: "read", expires: Date.now() + 10 * 60_000 });
  await audit(actor.uid, "media.private_access", path);
  return { url, expiresInSec: 600 };
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * صفحة مشاركة خفيفة تحتوي وسوم Open Graph لروابط الأخبار والمقالات،
 * لأن تطبيق الصفحة الواحدة لا يُقرأ من قبل واتساب وX. تعيد التوجيه فوراً للمنصة.
 * الاستخدام: https://<region>-<project>.cloudfunctions.net/share/p/<postId>
 */
export const share = onRequest({ region: REGION, memory: "256MiB", maxInstances: 10 }, async (req, res) => {
  const publicUrl = (process.env.PUBLIC_URL ?? "").replace(/\/$/, "");
  const id = req.path.split("/").filter(Boolean).pop() ?? "";
  const target = `${publicUrl}/p/${encodeURIComponent(id)}`;
  let title = "المجتمع الرقمي – المنذر";
  let desc = "منصة متوسطة المنذر بن عمرو الأنصاري";
  let image = `${publicUrl}/og-default.png`;
  if (/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    const s = await db.doc(`posts/${id}`).get();
    const p = s.data();
    if (p && p.status === "published" && p.visibility === "public") {
      title = p.title || title;
      desc = String(p.excerpt || p.body || desc).slice(0, 180);
      const img = (p.media ?? []).find((m: { kind: string }) => m.kind === "image");
      if (img?.url) image = img.url;
    }
  }
  res.set("Cache-Control", "public, max-age=300, s-maxage=600");
  res.send(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(target)}"><meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(target)}"><meta http-equiv="refresh" content="0;url=${esc(target)}">
</head><body><a href="${esc(target)}">${esc(title)}</a></body></html>`);
});
