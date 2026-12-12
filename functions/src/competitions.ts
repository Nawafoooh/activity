import { onCall, HttpsError } from "firebase-functions/v2/https";
import { randomInt } from "node:crypto";
import { LIMITS } from "./config";
import { db, FieldValue, Timestamp, requireMember, requireCap, rateLimit, audit, notify, assert, cleanText, roleLabel } from "./util";
import { callOpts } from "./opts";

type Kind = "quiz" | "poll" | "challenge";
const TOPICS = ["general", "cultural", "english", "science", "daily"];

/** إنشاء أو تعديل مسابقة. مفتاح الإجابة يحفظ في competitions/{id} ولا يصل للطلاب. */
export const saveCompetition = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "competition.manage");
  const d = req.data ?? {};
  const kind = String(d.kind) as Kind;
  assert(["quiz", "poll", "challenge"].includes(kind), "نوع المسابقة غير صالح.");
  const topic = TOPICS.includes(d.topic) ? d.topic : "general";
  const title = cleanText(d.title, 140);
  const question = cleanText(d.question, 500);
  const body = typeof d.body === "string" ? d.body.slice(0, 4000) : "";
  const startsAt = Timestamp.fromMillis(Number(d.startsAt));
  const endsAt = Timestamp.fromMillis(Number(d.endsAt));
  assert(Number.isFinite(Number(d.startsAt)) && Number.isFinite(Number(d.endsAt)) && endsAt.toMillis() > startsAt.toMillis(), "موعد النهاية يجب أن يكون بعد البداية.");
  let options: Array<{ id: string; label: string }> = [];
  if (kind !== "challenge") {
    assert(Array.isArray(d.options) && d.options.length >= 2 && d.options.length <= 6, "أضف من خيارين إلى ستة خيارات.");
    options = (d.options as unknown[]).map((o, i) => ({ id: `o${i + 1}`, label: cleanText(o, 120) }));
  }
  let answerKey: string | null = null;
  if (kind === "quiz") {
    assert(typeof d.answerIndex === "number" && d.answerIndex >= 0 && d.answerIndex < options.length, "حدد الإجابة الصحيحة.");
    answerKey = options[d.answerIndex].id;
  }
  const visibility = d.visibility === "members" ? "members" : "public";
  const media = Array.isArray(d.media) ? d.media.slice(0, 4) : [];

  const postRef = d.postId ? db.doc(`posts/${String(d.postId)}`) : db.collection("posts").doc();
  const existing = d.postId ? await postRef.get() : null;
  if (existing) assert(existing.exists && existing.data()!.type === "competition", "المسابقة غير موجودة.", "not-found");
  const prev = existing?.data()?.competition;
  if (prev && prev.entriesCount > 0) {
    assert(prev.kind === kind && JSON.stringify(prev.options) === JSON.stringify(options), "لا يمكن تغيير الأسئلة أو الخيارات بعد بدء المشاركات.", "failed-precondition");
  }

  const competition = {
    kind, topic, question, options, startsAt, endsAt,
    daily: topic === "daily",
    entriesCount: prev?.entriesCount ?? 0,
    tally: kind === "poll" ? (prev?.tally ?? Object.fromEntries(options.map((o) => [o.id, 0]))) : null,
    winners: prev?.winners ?? [],
    announced: prev?.announced ?? false,
  };
  const now = FieldValue.serverTimestamp();
  const base = {
    type: "competition", title, body, media, visibility, categoryId: d.categoryId ?? null,
    status: "published", featured: d.featured === true, allowComments: d.allowComments === true,
    competition, updatedAt: now,
  };
  if (existing) await postRef.update(base);
  else await postRef.set({
    ...base, publishAt: Timestamp.now(), createdAt: now, counts: { likes: 0, comments: 0, views: 0 },
    authorId: actor.uid, authorName: actor.name, authorRole: actor.role, authorRoleLabel: roleLabel(actor.role),
  });
  await db.doc(`competitions/${postRef.id}`).set({ answerKey, updatedBy: actor.uid, updatedAt: now }, { merge: true });
  await audit(actor.uid, existing ? "competition.update" : "competition.create", `posts/${postRef.id}`);
  return { postId: postRef.id };
});

export const submitCompetitionEntry = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  const postId = String(req.data?.postId ?? "");
  const postRef = db.doc(`posts/${postId}`);
  await rateLimit(`entry_${actor.uid}`, 60, 10);
  const entryRef = db.doc(`competition_entries/${postId}_${actor.uid}`);
  const keySnap = await db.doc(`competitions/${postId}`).get();

  return db.runTransaction(async (tx) => {
    const p = await tx.get(postRef);
    assert(p.exists && p.data()!.type === "competition" && p.data()!.status === "published", "المسابقة غير متاحة.", "not-found");
    const c = p.data()!.competition;
    const now = Date.now();
    if (now < c.startsAt.toMillis()) throw new HttpsError("failed-precondition", "المسابقة لم تبدأ بعد.");
    if (now > c.endsAt.toMillis()) throw new HttpsError("failed-precondition", "انتهى وقت المشاركة.");
    if ((await tx.get(entryRef)).exists) throw new HttpsError("already-exists", "سجلت مشاركتك من قبل. بالتوفيق!");

    let answer: string;
    let correct: boolean | null = null;
    if (c.kind === "challenge") {
      answer = cleanText(req.data?.answer, LIMITS.entryAnswerMax);
    } else {
      answer = String(req.data?.answer ?? "");
      assert(c.options.some((o: { id: string }) => o.id === answer), "اختر إجابة.");
      if (c.kind === "quiz") correct = keySnap.data()?.answerKey === answer;
    }
    tx.set(entryRef, {
      postId, uid: actor.uid, name: actor.name, role: actor.role,
      className: actor.grade ? `${actor.grade}/${actor.section}` : null,
      answer, correct, createdAt: FieldValue.serverTimestamp(),
    });
    const upd: Record<string, unknown> = { "competition.entriesCount": FieldValue.increment(1) };
    if (c.kind === "poll") upd[`competition.tally.${answer}`] = FieldValue.increment(1);
    tx.update(postRef, upd);
    // لا نكشف صحة الإجابة حتى إعلان النتائج — يمنع تسريب الإجابة بين الطلاب
    return { ok: true };
  });
});

/** إعلان الفائزين: سحب عشوائي عادل بين الإجابات الصحيحة، أو اختيار يدوي للتحديات. */
export const announceWinners = onCall(callOpts, async (req) => {
  const actor = await requireMember(req);
  await requireCap(actor, "competition.manage");
  const postId = String(req.data?.postId ?? "");
  const mode = String(req.data?.mode ?? "draw");
  const count = Math.min(Math.max(Number(req.data?.count ?? 1), 1), 10);
  const postRef = db.doc(`posts/${postId}`);
  const p = await postRef.get();
  assert(p.exists && p.data()!.type === "competition", "المسابقة غير موجودة.", "not-found");
  const c = p.data()!.competition;
  assert(Date.now() > c.endsAt.toMillis(), "أعلن النتائج بعد انتهاء المسابقة.", "failed-precondition");

  let picked: FirebaseFirestore.DocumentData[] = [];
  if (mode === "manual") {
    const uids = (req.data?.uids ?? []) as string[];
    assert(Array.isArray(uids) && uids.length > 0 && uids.length <= 10, "اختر الفائزين.");
    const snaps = await Promise.all(uids.map((u) => db.doc(`competition_entries/${postId}_${u}`).get()));
    assert(snaps.every((s) => s.exists), "أحد المختارين لم يشارك.");
    picked = snaps.map((s) => s.data()!);
  } else {
    assert(c.kind === "quiz", "السحب متاح لمسابقات الأسئلة فقط.");
    const pool = (await db.collection("competition_entries").where("postId", "==", postId).where("correct", "==", true).where("role", "==", "student").get()).docs.map((d) => d.data());
    for (let i = 0; i < count && pool.length; i++) picked.push(pool.splice(randomInt(pool.length), 1)[0]);
  }
  const winners = picked.map((w) => ({ uid: w.uid, name: w.name, className: w.className ?? null }));
  const answerKey = (await db.doc(`competitions/${postId}`).get()).data()?.answerKey ?? null;
  await postRef.update({ "competition.winners": winners, "competition.announced": true, "competition.revealedAnswer": answerKey, updatedAt: FieldValue.serverTimestamp() });
  await Promise.all(winners.map((w) => notify(w.uid, { kind: "winner", title: "مبروك! فزت في المسابقة", body: p.data()!.title, link: `/competitions/${postId}` })));
  await audit(actor.uid, "competition.announce", `posts/${postId}`, { mode, winners: winners.map((w) => w.uid) });
  return { winners };
});
