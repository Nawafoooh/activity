import { css } from "@emotion/react";
import { Award, Medal, Star, Users } from "lucide-react";
import { useAchievements } from "../lib/data";
import { useSeo } from "../lib/seo";
import { fmtHijri } from "../lib/format";
import { Page, PageTitle } from "../components/Shell";
import { EmptyState, ErrorState, Skeleton } from "../components/ui";
import { color, radius } from "../theme/tokens";
import type { Achievement } from "../lib/types";

export default function Excellence() {
  useSeo({ title: "لوحة التميز", description: "طالب الأسبوع، الفصل المتميز، والإنجازات في متوسطة المنذر." });
  const { items, loading, error } = useAchievements(60);
  const sow = items.filter((a) => a.kind === "student_of_week");
  const cow = items.filter((a) => a.kind === "class_of_week");
  const rest = items.filter((a) => !["student_of_week", "class_of_week"].includes(a.kind));
  return (
    <Page width={880}>
      <PageTitle title="لوحة التميز" sub="يختار المعلمون المتميزين وفق معايير تربوية معلنة — المبادرة، والالتزام، والأثر الإيجابي، والإنجاز — لا وفق عدد التعليقات أو الإعجابات." />
      {loading && <Skeleton h={180} r={radius.lg} />}
      {error && <ErrorState message={error} />}
      {!loading && !items.length && !error && <EmptyState icon={<Award size={24} />} title="بانتظار أول تكريم" />}
      <div css={css`display:grid;gap:14px;@media(min-width:720px){grid-template-columns:1fr 1fr;}`}>
        {sow[0] && <Hero a={sow[0]} label="طالب الأسبوع" icon={<Star size={20} />} />}
        {cow[0] && <Hero a={cow[0]} label="الفصل المتميز" icon={<Users size={20} />} />}
      </div>
      {rest.length > 0 && (
        <section css={css`margin-top:30px;`}>
          <h2 css={css`font-size:1.15rem;margin-bottom:12px;`}>إنجازات ومشاركات إيجابية</h2>
          <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:10px;`}>
            {rest.map((a) => (
              <li key={a.id} css={css`display:flex;gap:12px;padding:14px;border-radius:${radius.md};background:#fff;border:1px solid ${color.line};`}>
                <span css={css`display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:${color.dateWash};color:${color.date};flex-shrink:0;`}><Medal size={20} /></span>
                <div css={css`display:grid;gap:2px;`}>
                  <p css={css`font-weight:700;`}>{a.title}</p>
                  {(a.studentName || a.className) && <p css={css`font-size:.88rem;`}>{a.studentName}{a.className ? ` · ${a.className}` : ""}</p>}
                  {a.description && <p css={css`font-size:.88rem;color:${color.inkSoft};`}>{a.description}</p>}
                  <p css={css`font-size:.78rem;color:${color.muted};`}>المعيار: {a.criteria} · {fmtHijri(a.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sow.length > 1 && (
        <section css={css`margin-top:30px;`}>
          <h2 css={css`font-size:1.15rem;margin-bottom:12px;`}>طلاب الأسابيع السابقة</h2>
          <div css={css`display:flex;flex-wrap:wrap;gap:8px;`}>
            {sow.slice(1).map((a) => <span key={a.id} css={css`padding:8px 14px;border-radius:${radius.pill};background:#fff;border:1px solid ${color.line};font-size:.9rem;`}>{a.studentName} <span css={css`color:${color.muted};`}>· {a.weekOf ?? fmtHijri(a.createdAt)}</span></span>)}
          </div>
        </section>
      )}
    </Page>
  );
}

function Hero({ a, label, icon }: { a: Achievement; label: string; icon: React.ReactNode }) {
  return (
    <article css={css`border-radius:${radius.lg};background:${color.dateWash};padding:22px;display:grid;gap:8px;`}>
      <p css={css`display:flex;gap:8px;align-items:center;color:${color.date};font-weight:700;`}>{icon} {label}</p>
      <h2 css={css`font-size:1.6rem;`}>{a.kind === "class_of_week" ? a.className : a.studentName}</h2>
      {a.kind !== "class_of_week" && a.className && <p css={css`color:${color.inkSoft};`}>{a.className}</p>}
      <p css={css`font-weight:600;`}>{a.title}</p>
      {a.description && <p css={css`color:${color.inkSoft};font-size:.92rem;`}>{a.description}</p>}
      <p css={css`font-size:.8rem;color:${color.muted};border-top:1px solid ${color.dateLine};padding-top:8px;margin-top:4px;`}>المعيار: {a.criteria}</p>
    </article>
  );
}
