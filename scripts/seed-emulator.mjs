/**
 * يملأ Firebase Emulators ببيانات تجريبية واضحة للتطوير فقط.
 * لا يعمل إلا مع مشروع demo-* وعلى المحاكيات المحلية — لا يمس أي مشروع حقيقي.
 * الاستخدام: npm run emulators:fresh  (في نافذة)  ثم  npm run seed
 */
import { createRequire } from "node:module";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(__dirname, "../functions/package.json"));
const PROJECT = "demo-almunthir";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= "127.0.0.1:9199";
process.env.GCLOUD_PROJECT = PROJECT;

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { getStorage } = require("firebase-admin/storage");
initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = getFirestore(), auth = getAuth(), bucket = getStorage().bucket();

const sha = (s) => createHash("sha256").update(s).digest("hex");
const studentId = (phone) => "s_" + sha("student:" + phone).slice(0, 24);
const codeHash = (code, phone) => sha(`invite:${code}:${phone}`);
const ago = (h) => Timestamp.fromMillis(Date.now() - h * 3600_000);
const ahead = (h) => Timestamp.fromMillis(Date.now() + h * 3600_000);

// ---------- صور تجريبية (تُولَّد محلياً) ----------
const OUT = path.join(__dirname, "../.seed-media");
mkdirSync(OUT, { recursive: true });
const fontPath = path.join(__dirname, "../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2");
const font = readFileSync(fontPath).toString("base64");
const SCENES = [
  ["science", "#0F7A72", "#9FD3C9", "معمل العلوم"], ["reading", "#A9782A", "#F1DDB4", "ركن القراءة"],
  ["sports", "#33558A", "#B9CBE6", "اليوم الرياضي"], ["trip", "#3F7A3A", "#C9E3C4", "رحلة المسجد النبوي"],
  ["art", "#A04A2F", "#F0C7B6", "معرض الفنون"], ["national", "#0A5550", "#CFE7E2", "اليوم الوطني"],
  ["robot", "#5B4A7A", "#D6CCE6", "نادي الروبوت"], ["garden", "#2F6B4F", "#CDE6D7", "حديقة المدرسة"],
];
async function renderImages() {
  if (SCENES.every(([k]) => existsSync(path.join(OUT, `${k}.png`)))) return;
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { /* اختياري */ }
  if (!chromium) {
    // بدون Playwright: صور بلون مسطح عبر ffmpeg
    for (const [k, , c] of SCENES) for (const [w, h, sx] of [[1600, 1100, ""], [720, 1280, "_v"]])
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=${c}:s=${w}x${h}`, "-frames:v", "1", path.join(OUT, `${k}${sx}.png`)]);
    return;
  }
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [k, a, c, label] of SCENES) {
    for (const [w, h, suffix] of [[1600, 1100, ""], [720, 1280, "_v"]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.setContent(`<style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font})}</style>
      <body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${c};font-family:P;direction:rtl;position:relative">
        <svg width="${w}" height="${h}" style="position:absolute;inset:0"><defs><pattern id="l" width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 28h56M28 0v56" stroke="${a}" stroke-width="2" opacity=".25"/><rect x="22" y="22" width="12" height="12" fill="${a}" opacity=".3"/></pattern></defs>
        <rect width="100%" height="100%" fill="url(#l)"/><circle cx="${w * 0.72}" cy="${h * 0.38}" r="${Math.min(w, h) * 0.28}" fill="${a}" opacity=".85"/>
        <rect x="${w * 0.12}" y="${h * 0.55}" width="${w * 0.42}" height="${h * 0.3}" rx="28" fill="#fff" opacity=".7"/></svg>
        <div style="position:absolute;bottom:${h * 0.08}px;right:${w * 0.08}px;color:#12302F"><div style="font-size:${w * 0.05}px">${label}</div><div style="font-size:${w * 0.022}px;opacity:.7">صورة تجريبية — بيئة التطوير</div></div></body>`);
      await p.screenshot({ path: path.join(OUT, `${k}${suffix}.png`) });
    }
  }
  await b.close();
}
async function upload(local, dest, type) {
  await bucket.upload(local, { destination: dest, metadata: { contentType: type, metadata: { firebaseStorageDownloadTokens: "seed" } } });
  return `http://127.0.0.1:9199/v0/b/${bucket.name}/o/${encodeURIComponent(dest)}?alt=media&token=seed`;
}
async function img(uid, k) {
  const webp = path.join(OUT, `${k}.webp`);
  if (!existsSync(webp)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, `${k}.png`), "-vf", "scale=1280:-2", "-quality", "78", webp]);
  const small = path.join(OUT, `${k}_720.webp`);
  if (!existsSync(small)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, `${k}.png`), "-vf", "scale=720:-2", "-quality", "72", small]);
  const dest = `media/${uid}/seed_${k}.webp`;
  return { kind: "image", url: await upload(webp, dest, "image/webp"), thumb: await upload(small, `media/${uid}/seed_${k}_720.webp`, "image/webp"), path: dest, w: 1280, h: 880, alt: `صورة تجريبية: ${k}` };
}
async function vid(uid, k) {
  const mp4 = path.join(OUT, `${k}.mp4`);
  const poster = path.join(OUT, `${k}_v.webp`);
  if (!existsSync(mp4)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", path.join(OUT, `${k}_v.png`), "-vf", "zoompan=z='min(zoom+0.0012,1.15)':d=180:s=720x1280:fps=30,format=yuv420p", "-t", "6", "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-movflags", "+faststart", mp4]);
  if (!existsSync(poster)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, `${k}_v.png`), "-quality", "70", poster]);
  const dest = `media/${uid}/seed_${k}.mp4`;
  return { kind: "video", url: await upload(mp4, dest, "video/mp4"), path: dest, poster: await upload(poster, `media/${uid}/seed_${k}_poster.webp`, "image/webp"), w: 720, h: 1280, duration: 6 };
}

// ---------- الحسابات ----------
const STAFF = [
  { uid: "staff-principal", email: "principal@demo.test", name: "مدير المدرسة (تجريبي)", role: "principal", title: "مدير المدرسة" },
  { uid: "staff-sysadmin", email: "admin@demo.test", name: "مدير النظام (تجريبي)", role: "sysadmin", title: "مدير النظام" },
  { uid: "staff-lead", email: "lead@demo.test", name: "رائد النشاط (تجريبي)", role: "activity_lead", title: "رائد النشاط" },
  { uid: "staff-teacher", email: "teacher@demo.test", name: "أ. معلم العلوم (تجريبي)", role: "teacher", title: "معلم العلوم" },
];
const STUDENTS = [
  { uid: "stu-1", name: "طالب تجريبي أول", phone: "+966500000001", grade: "2", section: "3", code: "DEMO2345" },
  { uid: "stu-2", name: "طالب تجريبي ثاني", phone: "+966500000002", grade: "3", section: "1", code: "DEMO3456" },
];
// طالب في السجل لم يفعّل حسابه — لتجربة التسجيل: الجوال 0500000003 والرمز DEMO4567 الصف 1 الفصل 2
const UNCLAIMED = { name: "طالب تجريبي ثالث", phone: "+966500000003", grade: "1", section: "2", code: "DEMO4567" };

async function main() {
  console.log("• تصفير المحاكيات…");
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  console.log("• توليد الصور التجريبية…");
  await renderImages();

  console.log("• الحسابات…");
  for (const s of STAFF) {
    await auth.createUser({ uid: s.uid, email: s.email, password: "demo-password", displayName: s.name }).catch(() => {});
    await auth.setCustomUserClaims(s.uid, { role: s.role });
    await db.doc(`users/${s.uid}`).set({ displayName: s.name, role: s.role, title: s.title, avatar: "", bio: "", badges: [], status: "active", createdAt: ago(500), updatedAt: ago(1) });
  }
  for (const s of STUDENTS) {
    await auth.createUser({ uid: s.uid, phoneNumber: s.phone, displayName: s.name }).catch(() => {});
    await auth.setCustomUserClaims(s.uid, { role: "student" });
    const id = studentId(s.phone);
    await db.doc(`students/${id}`).set({ fullName: s.name, phone: s.phone, grade: s.grade, section: s.section, guardianConsent: true, codeHash: codeHash(s.code, s.phone), claimedBy: s.uid, claimedAt: ago(100), active: true, createdAt: ago(200), updatedAt: ago(100) });
    await db.doc(`users/${s.uid}`).set({ displayName: s.name, role: "student", grade: s.grade, section: s.section, studentId: id, avatar: "a2", bio: "", badges: [], status: "active", createdAt: ago(100), updatedAt: ago(1) });
  }
  await db.doc(`students/${studentId(UNCLAIMED.phone)}`).set({ fullName: UNCLAIMED.name, phone: UNCLAIMED.phone, grade: UNCLAIMED.grade, section: UNCLAIMED.section, guardianConsent: true, codeHash: codeHash(UNCLAIMED.code, UNCLAIMED.phone), claimedBy: null, claimedAt: null, active: true, createdAt: ago(200), updatedAt: ago(200) });

  console.log("• الإعدادات والتصنيفات…");
  await db.doc("school_settings/general").set({ schoolName: "متوسطة المنذر بن عمرو الأنصاري", preModeration: true, requireGuardianConsent: true, staffCommentsAutoApprove: true, protectSensitive: true, blurOnHidden: true });
  await db.doc("school_settings/permissions").set({ roles: { student: [], teacher: ["post.create"], activity_lead: ["post.create", "post.publish", "comment.moderate", "competition.manage", "achievements.manage", "categories.manage"] } });
  await db.doc("school_settings/moderation").set({ blockedWords: ["كلمةممنوعة"] });
  const cats = [["activities", "الأنشطة", "gallery"], ["events", "المناسبات", "gallery"], ["trips", "الرحلات", "gallery"], ["projects", "المشاريع", "gallery"]];
  for (const [i, [id, name, kind]] of cats.entries()) await db.doc(`categories/${id}`).set({ name, kind, order: i });

  console.log("• رفع الوسائط…");
  const L = STAFF[2], T = STAFF[3], P = STAFF[0];
  const m = {};
  for (const [k] of SCENES) m[k] = await img(L.uid, k);
  const v1 = await vid(L.uid, "science"), v2 = await vid(L.uid, "sports"), v3 = await vid(L.uid, "robot");

  const author = (s) => ({ authorId: s.uid, authorName: s.name, authorRole: s.role, authorRoleLabel: s.title });
  const base = (h, extra) => ({ status: "published", visibility: "public", publishAt: ago(h), createdAt: ago(h), updatedAt: ago(h), counts: { likes: Math.round(40 / (h + 1)) + 3, comments: 0, views: Math.round(400 / (h + 1)) + 20 }, media: [], body: "", featured: false, allowComments: true, protected: false, categoryId: null, ...extra });

  console.log("• المنشورات…");
  const posts = {
    welcome: { type: "news", title: "انطلاق المجتمع الرقمي لمتوسطة المنذر", body: "يسعدنا إطلاق المنصة الرقمية للمدرسة، مساحة تجمع أخبارنا وأنشطتنا وكتابات طلابنا. (محتوى تجريبي لبيئة التطوير)", featured: true, media: [m.national], ...author(P), h: 2 },
    lab: { type: "album", title: "تجارب الطلاب في معمل العلوم", body: "طلاب الصف الثاني يطبقون تجارب الكثافة والطفو بإشراف معلم العلوم. خلّنا نشوف إبداعكم في التعليقات!", media: [m.science, m.robot, m.garden], categoryId: "activities", ...author(T), h: 5 },
    announce: { type: "announcement", title: "موعد الاختبارات القصيرة للفصل الثاني", body: "تبدأ الاختبارات القصيرة يوم الأحد القادم وفق الجدول المرسل لأولياء الأمور. (إعلان تجريبي)", ...author(P), h: 9 },
    reading: { type: "photo", title: "ركن القراءة الجديد في المكتبة", body: "صار عندنا ركن قراءة هادئ في المكتبة، مفتوح في الفسحة.", media: [m.reading], categoryId: "projects", ...author(L), h: 26 },
    discussion: { type: "discussion", title: "كيف تجعل مدرستك أفضل؟", body: "شاركنا فكرة وحدة بسيطة تقدر تطبقها أنت وزملاءك هذا الأسبوع.", ...author(L), h: 30 },
    discussion2: { type: "discussion", title: "ما المهارة التي تريد تعلمها هذا الفصل؟", body: "برمجة؟ خط عربي؟ إلقاء؟ قل لنا، ونرتب لها نادياً.", ...author(T), h: 60 },
    achievement: { type: "achievement", title: "إنجاز جديد يستحق التقدير: المركز الثاني في مسابقة الروبوت", body: "فريق نادي الروبوت يحقق المركز الثاني على مستوى إدارة التعليم. (تجريبي)", media: [m.robot], ...author(L), h: 50 },
    trip: { type: "album", title: "زيارة المسجد النبوي ومعالم المدينة", body: "رحلة تعريفية بمعالم المدينة المنورة لطلاب الصف الأول.", media: [m.trip, m.garden], categoryId: "trips", visibility: "members", ...author(L), h: 80 },
    sports: { type: "photo", title: "اليوم الرياضي", body: "منافسات بين الفصول في كرة القدم والجري.", media: [m.sports], categoryId: "events", ...author(L), h: 100 },
    art: { type: "photo", title: "معرض أعمال التربية الفنية", body: "", media: [m.art], categoryId: "events", ...author(T), h: 130 },
    vid1: { type: "video", title: "دقيقة من معمل العلوم", body: "تجربة البركان في حصة العلوم.", media: [v1], ...author(T), h: 4 },
    vid2: { type: "video", title: "لقطات اليوم الرياضي", body: "", media: [v2], ...author(L), h: 28 },
    vid3: { type: "video", title: "نادي الروبوت يجهز للمنافسة", body: "", media: [v3], ...author(L), h: 70 },
    article: {
      type: "article", title: "القراءة اليومية: عشر دقائق تغيّر يومك", excerpt: "كيف بدأت عادة القراءة قبل النوم، وماذا تعلمت منها خلال شهر. مقال تجريبي.",
      media: [m.reading], readMinutes: 3, ...author(T), h: 20,
      blocks: [
        { t: "p", text: "في بداية الفصل قررت أقرأ عشر دقائق كل يوم قبل النوم. كان الهدف بسيطاً لدرجة أني ما توقعت يتغير شيء." },
        { t: "h", text: "الأسبوع الأول" },
        { t: "p", text: "أصعب شيء كان الالتزام. نسيت يومين، لكن وضعت الكتاب جنب الوسادة وصار يذكرني بنفسه." },
        { t: "q", text: "القراءة ليست وقتاً تأخذه من يومك، بل نافذة تضيفها إليه.", cite: "من دفتر ملاحظاتي" },
        { t: "p", text: "بعد شهر، أنهيت كتابين، وصرت أكتب ملخصاً صغيراً لكل فصل. جرّبها وقل لنا وش تعلمت." },
      ],
    },
    article2: { type: "article", title: "تقرير: أسبوع العلوم في مدرستنا", excerpt: "تغطية صحفية لفعاليات أسبوع العلوم (تجريبي).", media: [m.science], readMinutes: 2, ...author(L), h: 75, blocks: [{ t: "p", text: "شهد أسبوع العلوم مشاركة واسعة من الطلاب في التجارب والعروض." }] },
    pending: { type: "news", title: "منشور معلم بانتظار المراجعة", body: "مثال لمنشور أرسله معلم ولم يُعتمد بعد.", status: "pending", ...author(T), h: 1 },
    scheduled: { type: "announcement", title: "إعلان مجدول للغد", body: "يُنشر تلقائياً.", status: "scheduled", publishAt: ahead(20), ...author(L), h: 1 },
  };
  for (const [id, { h, ...p }] of Object.entries(posts)) {
    const doc = base(h, p);
    if (p.blocks) doc.body = p.blocks.filter((b) => b.text).map((b) => b.text).join("\n\n");
    await db.doc(`posts/${id}`).set(doc);
  }

  console.log("• المسابقات…");
  const comp = async (id, c, key, extra) => {
    await db.doc(`posts/${id}`).set(base(extra.h ?? 1, { type: "competition", title: extra.title, body: extra.body ?? "", ...author(L), allowComments: false, competition: c }));
    await db.doc(`competitions/${id}`).set({ answerKey: key, updatedBy: L.uid });
  };
  await comp("daily", { kind: "quiz", topic: "daily", daily: true, question: "كم عدد أبواب المسجد النبوي الرئيسية في التوسعات الحديثة تقريباً؟", options: [{ id: "o1", label: "أقل من 20" }, { id: "o2", label: "قرابة 40" }, { id: "o3", label: "أكثر من 80" }], startsAt: ago(2), endsAt: ahead(10), entriesCount: 0, tally: null, winners: [], announced: false }, "o3", { title: "سؤال اليوم", h: 2 });
  await comp("poll", { kind: "poll", topic: "general", daily: false, question: "أي نادٍ تبي نفتحه الفصل الجاي؟", options: [{ id: "o1", label: "نادي البرمجة" }, { id: "o2", label: "نادي الخط العربي" }, { id: "o3", label: "نادي الإلقاء" }], startsAt: ago(20), endsAt: ahead(72), entriesCount: 3, tally: { o1: 2, o2: 0, o3: 1 }, winners: [], announced: false }, null, { title: "صوّت: النادي القادم", h: 20 });
  await comp("english", { kind: "challenge", topic: "english", daily: false, question: "Write three sentences about your favourite place in Madinah.", options: [], startsAt: ago(30), endsAt: ahead(48), entriesCount: 0, tally: null, winners: [], announced: false }, null, { title: "تحدي الإنجليزي الأسبوعي", h: 30, body: "أفضل ثلاث مشاركات تُعرض في المجلة." });
  await comp("past", { kind: "quiz", topic: "science", daily: false, question: "ما الكوكب الأقرب إلى الشمس؟", options: [{ id: "o1", label: "عطارد" }, { id: "o2", label: "الزهرة" }], startsAt: ago(200), endsAt: ago(150), entriesCount: 2, tally: null, winners: [{ uid: "stu-2", name: STUDENTS[1].name, className: "3/1" }], announced: true, revealedAnswer: "o1" }, "o1", { title: "تحدي علمي: الكواكب", h: 200 });

  console.log("• التعليقات والتميز…");
  const S1 = STUDENTS[0], S2 = STUDENTS[1];
  const cm = async (postId, s, body, status, h, parentId = null) => {
    const ref = await db.collection("comments").add({ postId, parentId, authorId: s.uid, authorName: s.name, authorRole: s.role ?? "student", authorRoleLabel: s.title ?? "طالب", authorClass: s.grade ? `${s.grade}/${s.section}` : null, body, status, createdAt: ago(h) });
    if (status === "approved") await db.doc(`posts/${postId}`).update({ "counts.comments": FieldValue.increment(1) });
    return ref.id;
  };
  const c1 = await cm("discussion", S1, "نسوي حملة نظافة للساحة كل خميس، وكل فصل ياخذ أسبوع.", "approved", 20);
  await cm("discussion", { ...L, title: "رائد النشاط" }, "فكرة ممتازة! نعتمدها من الأسبوع الجاي.", "approved", 18, c1);
  await cm("discussion", S2, "نخلي لوحة في الممر لأفكار الطلاب.", "approved", 15);
  await cm("lab", S2, "التجربة كانت ممتعة جداً، نبي نعيدها!", "approved", 3);
  await cm("lab", S1, "متى التجربة الجاية؟", "pending", 1);
  await cm("article", S1, "جربت الفكرة وفعلاً فرقت معي.", "pending", 2);

  const ach = (kind, extra) => db.collection("achievements").add({ kind, criteria: "المبادرة والمشاركة الفاعلة في الأنشطة", visibility: "public", awardedBy: L.uid, createdAt: ago(10), description: "", ...extra });
  await ach("student_of_week", { title: "مبادرة تنظيم ركن القراءة", studentUid: S1.uid, studentName: S1.name, className: "الثاني المتوسط – فصل 3", weekOf: "الأسبوع 12" });
  await ach("class_of_week", { title: "أعلى نسبة انضباط وحضور", className: "الثالث المتوسط – فصل 1", criteria: "الالتزام والانضباط" });
  await ach("achievement", { title: "المركز الثاني في مسابقة الروبوت", studentUid: S2.uid, studentName: S2.name, className: "الثالث المتوسط – فصل 1", criteria: "تمثيل المدرسة في مسابقة" });

  await db.collection(`users/${S1.uid}/notifications`).add({ kind: "comment_approved", title: "تم نشر تعليقك", body: "نسوي حملة نظافة للساحة…", link: "/p/discussion", read: false, createdAt: ago(18) });

  console.log("\n✔ تم. حسابات التجربة:");
  console.log("  منسوبون (البريد / كلمة المرور demo-password):", STAFF.map((s) => s.email).join("، "));
  console.log("  طالب مفعّل: الجوال 0500000001 — رمز التحقق يظهر في سجل محاكي Auth أو واجهة المحاكي");
  console.log("  تجربة التسجيل: الجوال 0500000003، الرمز DEMO4567، الصف الأول، الفصل 2");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
