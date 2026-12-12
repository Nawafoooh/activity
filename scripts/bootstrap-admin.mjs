/**
 * إنشاء أول حساب "مدير نظام" في مشروع Firebase الحقيقي + الإعدادات الافتراضية.
 * يُشغَّل مرة واحدة من جهاز المشرف التقني فقط، بمفتاح خدمة لا يُرفع إلى GitHub أبداً.
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *     node scripts/bootstrap-admin.mjs you@school.edu.sa "الاسم"
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(__dirname, "../package.json"));
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

// في GitHub Actions يُمرَّر البريد عبر سرّ مقنَّع ولا يُطبع شيء حساس في السجلات (المستودع عام).
const inCI = !!process.env.CI;
const [email, name] = inCI ? [process.env.ADMIN_EMAIL, process.env.ADMIN_NAME || "مدير النظام"] : process.argv.slice(2);
if (!email || !name) { console.error('الاستخدام: node scripts/bootstrap-admin.mjs <email> "<الاسم>"'); process.exit(1); }
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) { console.error("اضبط GOOGLE_APPLICATION_CREDENTIALS على مسار مفتاح الخدمة."); process.exit(1); }

initializeApp({ credential: applicationDefault() });
const db = getFirestore(), auth = getAuth();

let user;
try { user = await auth.getUserByEmail(email); } catch { user = await auth.createUser({ email, displayName: name }); }

// بديل عن بريد "نسيت كلمة المرور": كلمة مرور أولى من سرّ ADMIN_PASSWORD.
// تُضبط مرة واحدة فقط، ولا تستبدل كلمة مرور عيّنها المدير بنفسه.
const initialPassword = process.env.ADMIN_PASSWORD;
if (initialPassword && !user.providerData.some((p) => p.providerId === "password") && !user.passwordHash) {
  if (initialPassword.length < 10) { console.error("ADMIN_PASSWORD يجب أن تكون 10 أحرف على الأقل."); process.exit(1); }
  user = await auth.updateUser(user.uid, { password: initialPassword, emailVerified: true });
  console.log("✔ ضُبطت كلمة المرور الأولى من السر ADMIN_PASSWORD. احذف السر الآن من GitHub.");
}
await db.doc(`users/${user.uid}`).set({ displayName: name, role: "sysadmin", title: "مدير النظام", avatar: "", bio: "", badges: [], status: "active", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });

const ensure = async (p, data) => { const r = db.doc(p); if (!(await r.get()).exists) await r.set(data); };
await ensure("school_settings/general", { schoolName: "متوسطة المنذر بن عمرو الأنصاري", preModeration: true, requireGuardianConsent: true, staffCommentsAutoApprove: true, protectSensitive: true, blurOnHidden: true });
await ensure("school_settings/permissions", { roles: { student: [], teacher: ["post.create"], activity_lead: ["post.create", "post.publish", "comment.moderate", "competition.manage", "achievements.manage", "categories.manage"] } });
await ensure("school_settings/moderation", { blockedWords: [] });
await db.collection("audit_logs").add({ actorUid: null, action: "bootstrap.sysadmin", target: `users/${user.uid}`, details: { email }, at: FieldValue.serverTimestamp() });

if (inCI) {
  console.log("✔ حساب مدير النظام جاهز. عيّن كلمة المرور من صفحة الدخول ← \"نسيت كلمة المرور\".");
} else {
  console.log("✔ مدير النظام جاهز:", email);
  console.log("رابط تعيين كلمة المرور:", await auth.generatePasswordResetLink(email));
}
process.exit(0);
