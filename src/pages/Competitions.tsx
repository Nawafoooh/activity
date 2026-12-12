import { css } from "@emotion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Trophy } from "lucide-react";
import { usePostFeed, useInView } from "../lib/data";
import { useSeo } from "../lib/seo";
import { fmtCountdown, fmtHijri, fmtNum } from "../lib/format";
import { Page, PageTitle } from "../components/Shell";
import { competitionPhase } from "../components/CompetitionEntry";
import { Chip, EmptyState, ErrorState, Skeleton } from "../components/ui";
import { color, radius } from "../theme/tokens";
import type { Post } from "../lib/types";

const TOPIC: Record<string, string> = { general: "عامة", cultural: "ثقافية", english: "تحدي الإنجليزي", science: "تحدي علمي", daily: "سؤال اليوم" };
const KIND: Record<string, string> = { quiz: "سؤال", poll: "تصويت", challenge: "تحدٍ" };

export default function Competitions() {
  useSeo({ title: "المسابقات والتحديات", description: "مسابقات ثقافية وعلمية وتحديات اللغة الإنجليزية في متوسطة المنذر." });
  const feed = usePostFeed({ type: "competition", pageSize: 20 });
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); });
  const [tab, setTab] = useState<"open" | "ended">("open");
  const list = feed.items.filter((p) => (tab === "open" ? competitionPhase(p) !== "ended" : competitionPhase(p) === "ended"));
  return (
    <Page>
      <PageTitle title="المسابقات" sub="شارك زملاءك التحدي. الفائزون يُعلنون هنا وفي لوحة التميز." />
      <div css={css`display:flex;gap:8px;margin-bottom:16px;`}>
        <Chip active={tab === "open"} onClick={() => setTab("open")}>القائمة والقادمة</Chip>
        <Chip active={tab === "ended"} onClick={() => setTab("ended")}>الأرشيف</Chip>
      </div>
      <div css={css`display:grid;gap:12px;`}>
        {list.map((p) => <CompCard key={p.id} post={p} />)}
        {feed.loading && <><Skeleton h={130} r={radius.lg} /><Skeleton h={130} r={radius.lg} /></>}
        {feed.error && <ErrorState message={feed.error} onRetry={feed.reload} />}
        {!feed.loading && !list.length && !feed.error && <EmptyState icon={<Trophy size={24} />} title={tab === "open" ? "ما فيه مسابقات مفتوحة الآن" : "الأرشيف فاضي"} body={tab === "open" ? "ترقب المسابقة الجاية!" : undefined} />}
        <div ref={sentinel} />
      </div>
    </Page>
  );
}

/** عنوان المسابقة كما يراه الطالب: إن كان العنوان مجرد اسم النوع ("سؤال اليوم") نعرض السؤال نفسه. */
export function compHeadline(post: Post) {
  const c = post.competition!;
  const t = post.title.trim();
  return !t || t === TOPIC[c.topic] ? c.question : t;
}

/** الوقت المتبقي شريطاً يتناقص: يرى الطالب بنظرة كم بقي من نافذة المشاركة. */
export function TimeLeft({ post }: { post: Post }) {
  const c = post.competition!;
  const phase = competitionPhase(post);
  const start = c.startsAt.toMillis(), end = c.endsAt.toMillis();
  const left = Math.max(0, Math.min(1, (end - Date.now()) / Math.max(1, end - start)));
  const label = phase === "upcoming" ? `تبدأ بعد ${fmtCountdown(c.startsAt)}` : phase === "active" ? `باقي ${fmtCountdown(c.endsAt)}` : `انتهت ${fmtHijri(c.endsAt)}`;
  return (
    <div css={css`display:grid;gap:6px;`}>
      <div css={css`display:flex;justify-content:space-between;gap:10px;font-size:.82rem;`}>
        <span css={css`display:inline-flex;align-items:center;gap:6px;font-weight:600;color:${phase === "active" ? color.date : color.muted};`}><Clock size={14} aria-hidden /> {label}</span>
        <span className="num" css={css`color:${color.muted};`}>{fmtNum(c.entriesCount)} مشارك</span>
      </div>
      {phase === "active" && (
        <div role="presentation" css={css`height:6px;border-radius:6px;background:${color.dateLine};overflow:hidden;`}>
          <div css={css`height:100%;width:${(left * 100).toFixed(1)}%;background:${color.dateBright};border-radius:6px;margin-inline-start:auto;`} />
        </div>
      )}
    </div>
  );
}

function CompCard({ post }: { post: Post }) {
  const c = post.competition!;
  const phase = competitionPhase(post);
  const headline = compHeadline(post);
  const winner = c.announced && c.winners.length > 0 ? c.winners[0] : null;
  return (
    <Link to={`/competitions/${post.id}`} css={css`
      display:grid;gap:12px;padding:18px;border-radius:${radius.lg};
      background:${phase === "active" ? "#fff" : color.paper};border:1px solid ${phase === "active" ? color.dateLine : color.line};
      transition:border-color .15s, transform .2s;
      &:hover{border-color:${color.dateBright};}
      &:active{transform:scale(.99);}
    `}>
      <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>
        <Chip tone="date">{TOPIC[c.topic] ?? "مسابقة"}</Chip>
        <Chip>{KIND[c.kind]}</Chip>
      </div>
      <h2 dir="auto" css={css`font-size:1.2rem;line-height:1.55;text-wrap:pretty;`}>{headline}</h2>
      {headline !== c.question && <p dir="auto" css={css`color:${color.inkSoft};font-size:.95rem;line-height:1.7;`}>{c.question}</p>}
      {winner
        ? <p css={css`display:flex;align-items:center;gap:8px;font-weight:700;color:${color.date};`}><Trophy size={17} aria-hidden /> الفائز: {winner.name}{c.winners.length > 1 ? ` و${fmtNum(c.winners.length - 1)} آخرون` : ""}</p>
        : <TimeLeft post={post} />}
    </Link>
  );
}
export { TOPIC as COMP_TOPIC, KIND as COMP_KIND };
