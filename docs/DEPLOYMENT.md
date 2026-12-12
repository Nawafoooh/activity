# النشر

الواجهة ملفات ثابتة (`dist/`) والمنطق في Firebase، فالمشروع ينتقل بين الاستضافات بلا تعديل شيفرة.

## 1) فحص الاستضافة الحالية

| نوع الاستضافة | يصلح؟ | ملاحظة |
|---|---|---|
| استضافة مشتركة cPanel / Apache / LiteSpeed | ✓ | ارفع محتوى `dist/` إلى `public_html`. ملف `.htaccess` مضمّن (توجيه SPA، HTTPS، ترويسات أمان، تخزين مؤقت) |
| VPS بـ Nginx | ✓ | استخدم `deploy/nginx.conf` |
| Firebase Hosting | ✓ (الأبسط) | `firebase.json` جاهز؛ `npx firebase deploy --only hosting` |
| Netlify / Vercel / Cloudflare Pages | ✓ | أمر البناء `npm run build`، المجلد `dist`، وأضف إعادة توجيه كل المسارات إلى `/index.html` |
| استضافة تدعم Node فقط (Next.js runtime) | ✓ | لا نحتاج Node على الاستضافة أصلاً |

أرسل لي نوع لوحة التحكم (cPanel/Plesk/VPS…) أو صلاحية الوصول لأجهز أوامر الرفع المناسبة لها بالضبط.

## 2) مشروع Firebase

1. أنشئ مشروعاً في console.firebase.google.com وفعّل خطة **Blaze** (مطلوبة للدوال وSMS؛ التكلفة المتوقعة لمدرسة واحدة منخفضة جداً، وفعّل تنبيه ميزانية).
2. **Firestore:** أنشئ قاعدة بيانات Native في `me-central2`.
3. **Storage:** أنشئ الحاوية في `me-central2`.
4. **Authentication:** فعّل Phone و Email/Password. في Settings ← SMS region policy اسمح بالسعودية فقط. أضف نطاقك إلى Authorized domains.
5. **App Check:** أنشئ مفتاح reCAPTCHA Enterprise لنطاقك وسجّل تطبيق الويب.
6. Project settings ← Your apps ← Web: انسخ القيم.

## 3) الإعداد المحلي للنشر

```bash
cp .env.example .env.production.local
```

املأ `VITE_FIREBASE_*` و`VITE_APPCHECK_SITE_KEY` و`VITE_PUBLIC_URL`.

```bash
cp functions/.env.example functions/.env
```

```bash
cp .firebaserc.example .firebaserc
```

ضع معرّف المشروع في `.firebaserc`، ثم سجّل الدخول:

```bash
npx firebase login
```

## 4) نشر الخادم

```bash
npx firebase deploy --only firestore,storage,functions
```

ثم امنح حساب خدمة الدوال صلاحية توقيع الروابط (مرة واحدة):

```bash
gcloud projects add-iam-policy-binding PROJECT_ID --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" --role="roles/iam.serviceAccountTokenCreator"
```

## 5) أول مدير نظام

نزّل مفتاح خدمة من Project settings ← Service accounts واحفظه باسم `service-account.json` في جذر المشروع (متجاهَل في Git)، ثم:

```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run bootstrap-admin -- you@school.edu.sa "نواف الصبحي"
```

افتح الرابط الذي يظهر لتعيين كلمة المرور، ثم **احذف ملف المفتاح** من جهازك. بعدها كل الحسابات تُنشأ من لوحة الإدارة: المنسوبون ← إضافة منسوب، والطلاب ← استيراد.

## 6) بناء الواجهة ورفعها

```bash
npm run build
```

ارفع **محتوى** مجلد `dist/` (بما فيه `.htaccess` و`sw.js` و`manifest.webmanifest`) إلى جذر الموقع.

## النطاق وSSL

- **cPanel:** Domains ← وجّه النطاق إلى `public_html`، ثم SSL/TLS Status ← AutoSSL (Let's Encrypt مجاني). `.htaccess` يحوّل HTTP إلى HTTPS تلقائياً.
- **VPS:** `sudo certbot --nginx -d example.edu.sa`.
- **Firebase Hosting:** Hosting ← Add custom domain، أضف سجلات DNS المعروضة؛ الشهادة تلقائية.
- بعد ربط النطاق: أضفه إلى Authorized domains في Firebase Auth، وإلى قيود مفتاح API، وحدّث `PUBLIC_URL` في `functions/.env` ثم أعد نشر الدوال.
- PWA تتطلب HTTPS.

## التحديثات

```bash
git pull && npm ci && npm run build
```

ثم ارفع `dist/` من جديد. Service Worker يحدّث الأجهزة تلقائياً، والملفات القديمة في `assets/` يمكن حذفها بعد يوم.

## النسخ الاحتياطي

فعّل Scheduled backups لـ Firestore من لوحة Google Cloud (يومي، احتفاظ 14 يوماً).
