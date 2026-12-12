# المجتمع الرقمي – المنذر

منصة رقمية لمتوسطة المنذر بن عمرو الأنصاري بالمدينة المنورة: موجز أخبار، مقاطع قصيرة، حوارات طلابية، مجلة إلكترونية، مسابقات، معرض صور، ولوحة تميز، مع لوحة إدارة كاملة ونظام صلاحيات.

| | |
|---|---|
| مدير المدرسة | خالد المطيري |
| رائد النشاط | عبدالله المويعزي |
| التطوير والإشراف التقني | نواف الصبحي |

---

## التقنيات

| الطبقة | الاختيار | السبب |
|---|---|---|
| الواجهة | React 19 + TypeScript + Vite | تطبيق ثابت (Static) يعمل على **أي** استضافة: cPanel، Nginx، Firebase Hosting، Netlify… |
| الأنماط | Emotion (CSS-in-JS) | نظام تصميم بالرموز (tokens) في `src/theme` |
| الحركة | Motion (LazyMotion) | حركات خفيفة تُحمّل عند الحاجة وتحترم "تقليل الحركة" |
| البيانات | Cloud Firestore | استعلامات بالمؤشر (cursor) وتخزين محلي دون اتصال |
| الهوية | Firebase Authentication | الطلاب بالجوال (SMS)، المنسوبون بالبريد |
| الملفات | Firebase Storage | صور WebP مضغوطة + نسخة 720px للجوال، فيديو 720p |
| منطق الخادم | Cloud Functions (Node 22) | كل العمليات الحساسة: التعليقات، الإعجابات، المسابقات، الحسابات |
| الحماية | Security Rules + App Check | الصلاحيات تُفرض في الخادم وليس بإخفاء الأزرار |
| PWA | vite-plugin-pwa | تثبيت على الشاشة الرئيسية + عمل دون اتصال |

**لماذا ليس Next.js؟** نوع الاستضافة غير معروف بعد. تطبيق Vite الثابت يعمل على أي استضافة (حتى الاستضافة المشتركة)، والمنطق الحساس كله في Cloud Functions، فلا حاجة لخادم Node على الاستضافة. روابط المشاركة في واتساب وX تعرض معاينة عبر الدالة `share`.

## هيكل المشروع

```
├── src/
│   ├── pages/         الصفحات العامة (الرئيسية، الموجز، قصير، المجلة، المسابقات…)
│   ├── admin/         لوحة الإدارة (تُحمّل منفصلة عند الحاجة)
│   ├── components/    المكونات المشتركة (البطاقة، التعليقات، الحماية، الأزرار…)
│   ├── lib/           Firebase، المصادقة، الاستعلامات، الوسائط، التنسيق
│   └── theme/         رموز التصميم والأنماط العامة
├── functions/src/     Cloud Functions (الحسابات، التفاعلات، المسابقات، المحتوى)
├── firestore.rules    قواعد أمان قاعدة البيانات
├── storage.rules      قواعد أمان الملفات
├── firestore.indexes.json
├── tests/rules/       اختبارات قواعد الأمان (24 اختباراً)
├── tests/functions/   اختبارات تكامل الدوال (13 اختباراً)
├── scripts/           بذرة بيانات تجريبية + إنشاء أول مدير نظام
├── deploy/            مثال إعداد Nginx
├── public/.htaccess   إعداد Apache/cPanel
└── docs/              المعمارية، نظام التصميم، الأمان، النشر
```

## التشغيل المحلي

المتطلبات: Node.js 22، Java 21+ (لمحاكيات Firebase)، ffmpeg (اختياري لبذرة الفيديو).

```bash
npm install
```

```bash
npm install --prefix functions && npm --prefix functions run build
```

في نافذة أولى شغّل محاكيات Firebase (لا تتصل بأي خدمة حقيقية):

```bash
npm run emulators:fresh
```

في نافذة ثانية املأها ببيانات تجريبية واضحة ثم شغّل الواجهة:

```bash
npm run seed
```

```bash
npm run dev
```

افتح http://127.0.0.1:5173 — يظهر شريط "بيئة تطوير محلية" في أعلى الصفحات.

**حسابات التجربة** (كلمة المرور `demo-password`):
`principal@demo.test` · `admin@demo.test` · `lead@demo.test` · `teacher@demo.test`

**طالب:** الجوال `0500000001`؛ رمز SMS يظهر في واجهة المحاكي http://127.0.0.1:4000/auth.
**تجربة تفعيل حساب جديد:** الجوال `0500000003`، رمز التسجيل `DEMO4567`، الصف الأول، الفصل 2.

## الاختبارات

مع إيقاف المحاكيات (تُشغَّل تلقائياً):

```bash
npm test
```

أو مع محاكيات تعمل مسبقاً:

```bash
npm run test:live
```

تغطي الاختبارات: قراءة الزائر والعضو، منع انتحال الاسم والصفة، منع تزوير العدادات، سرية مفاتيح الإجابات وأرقام الجوالات، تفعيل حساب الطالب، فلترة الروابط وأرقام التواصل، حد المعدل، المراجعة المسبقة، الإيقاف، وسجل التدقيق.

## النشر

التفاصيل الكاملة في [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). باختصار:

1. أنشئ مشروع Firebase (المنطقة `me-central2` الدمام موصى بها) وفعّل Authentication (Phone + Email)، Firestore، Storage، Functions (خطة Blaze)، App Check.
2. انسخ `.env.example` إلى `.env.production.local` واملأ القيم، وانسخ `functions/.env.example` إلى `functions/.env`.
3. انسخ `.firebaserc.example` إلى `.firebaserc` وضع معرف المشروع.
4. انشر القواعد والدوال:

```bash
npx firebase deploy --only firestore,storage,functions
```

5. أنشئ أول مدير نظام (بمفتاح خدمة محلي لا يُرفع أبداً):

```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json npm run bootstrap-admin -- you@school.edu.sa "الاسم"
```

6. ابنِ الواجهة وارفع مجلد `dist/` إلى الاستضافة:

```bash
npm run build
```

## الوثائق

- [المعمارية وقاعدة البيانات](docs/ARCHITECTURE.md)
- [نظام التصميم](docs/DESIGN_SYSTEM.md)
- [الأمان والخصوصية وحدود حماية المحتوى](docs/SECURITY.md)
- [النشر والنطاق وSSL](docs/DEPLOYMENT.md)

## الأسرار

لا يُرفع إلى GitHub: `.env.local`، `.env.production.local`، `functions/.env`، `.firebaserc`، أي `service-account*.json`. قيم `VITE_FIREBASE_*` معرفات عامة تظهر في المتصفح بطبيعتها؛ الحماية الحقيقية في قواعد الأمان وApp Check.
