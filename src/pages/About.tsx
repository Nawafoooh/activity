import { css } from "@emotion/react";
import { useSeo } from "../lib/seo";
import { Page } from "../components/Shell";
import { Mark, LatticeBg } from "../components/Logo";
import { color, radius } from "../theme/tokens";

const CREDITS = [
  { role: "مدير المدرسة", name: "خالد المطيري" },
  { role: "رائد النشاط", name: "عبدالله المويعزي" },
  { role: "التطوير والإشراف التقني", name: "نواف الصبحي" },
];

export default function About() {
  useSeo({ title: "عن المنصة", description: "المجتمع الرقمي لمتوسطة المنذر بن عمرو الأنصاري: رؤيته، والقائمون عليه، وسياسة الخصوصية." });
  return (
    <Page>
      <section css={css`position:relative;overflow:hidden;border-radius:${radius.lg};background:${color.mist};padding:28px 22px;display:grid;gap:12px;margin-bottom:28px;`}>
        <LatticeBg opacity={0.06} />
        <div css={css`position:relative;display:grid;gap:12px;`}>
          <Mark size={52} />
          <h1 css={css`font-size:1.8rem;line-height:1.35;`}>المجتمع الرقمي – المنذر</h1>
          <p css={css`font-size:1.05rem;color:${color.inkSoft};max-width:52ch;line-height:1.9;`}>
            منصة متوسطة المنذر بن عمرو الأنصاري بالمدينة المنورة. نجمع فيها أخبار المدرسة وأنشطتها، وكتابات طلابنا، والمسابقات والحوارات، في مساحة آمنة يشرف عليها المعلمون.
          </p>
        </div>
      </section>

      <section aria-labelledby="team" css={css`margin-bottom:32px;`}>
        <h2 id="team" css={css`font-size:1.15rem;margin-bottom:12px;`}>القائمون على المنصة</h2>
        <dl css={css`margin:0;display:grid;border:1px solid ${color.line};border-radius:${radius.lg};background:#fff;overflow:hidden;`}>
          {CREDITS.map((c, i) => (
            <div key={c.role} css={css`display:flex;justify-content:space-between;gap:12px;padding:16px 18px;border-top:${i ? `1px solid ${color.line}` : 0};`}>
              <dt css={css`color:${color.muted};`}>{c.role}</dt>
              <dd css={css`margin:0;font-weight:700;`}>{c.name}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="privacy" aria-labelledby="privacy-h" css={prose}>
        <h2 id="privacy-h">سياسة الخصوصية وحماية الطلاب</h2>
        <p>صُممت المنصة لطلاب المرحلة المتوسطة، لذلك وضعنا الخصوصية قبل أي ميزة:</p>
        <ul>
          <li>حسابات الطلاب لا تُفعّل إلا ببطاقة تفعيل تصدرها إدارة المدرسة لكل طالب من سجلها المعتمد، مع موافقة ولي الأمر عند اشتراطها.</li>
          <li>لا نطلب من الطالب رقم جواله ولا بريده، ولا نخزّنهما أصلاً.</li>
          <li>لا توجد رسائل خاصة بين الطلاب. كل التفاعل علني ومرئي للمشرفين.</li>
          <li>تعليقات الطلاب تمر بمراجعة المشرف قبل ظهورها، وتُمنع فيها الروابط وأرقام التواصل والكلمات غير اللائقة.</li>
          <li>أسماء الطلاب وتعليقاتهم لا تظهر للزوار غير المسجلين.</li>
          <li>يستخدم الطلاب صوراً رمزية جاهزة بدل صورهم الشخصية.</li>
          <li>صور الأنشطة تُنشر من حسابات المعلمين فقط، ويمكن جعل أي منشور خاصاً بأعضاء المدرسة.</li>
          <li>كل إجراء إداري (نشر، حذف، إيقاف حساب، تغيير صلاحية) يُسجّل في سجل تدقيق.</li>
          <li>لطلب حذف بيانات طالب أو صورة، يتواصل ولي الأمر مع إدارة المدرسة.</li>
        </ul>
        <h3>عن حماية المحتوى من النسخ والتصوير</h3>
        <p>
          نضع على المحتوى الحساس علامة مائية باسم المستخدم وتاريخ العرض، ونخفيه عند مغادرة الصفحة، ونعطّل النسخ والقائمة السياقية فيه، والصور المخصصة لأعضاء المدرسة لا تُفتح لغيرهم حتى برابط مباشر.
          هذه وسائل ردع وتتبع، ولا يستطيع أي متصفح منع لقطة الشاشة أو التصوير بجهاز آخر بشكل مضمون، على iPhone أو Android أو الكمبيوتر. لذلك لا نرفع إلى المنصة ما لا يصح أن يُرى خارج المدرسة. المقاطع تُعرض من يوتيوب كمقاطع غير مدرجة، فلا تُرفع عليها مقاطع خاصة.
        </p>
      </section>
    </Page>
  );
}
const prose = css`
  display:grid;gap:12px;line-height:1.95;color:${color.inkSoft};
  & h2 { font-size:1.15rem; color:${color.ink}; }
  & h3 { font-size:1rem; color:${color.ink}; margin-top:8px; }
  & ul { margin:0; padding-inline-start:20px; display:grid; gap:6px; }
`;
