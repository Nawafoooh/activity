import { css } from "@emotion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Trophy } from "lucide-react";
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

function CompCard({ post }: { post: Post }) {
  const c = post.competition!;
  const phase = competitionPhase(post);
  return (
    <Link to={`/competitions/${post.id}`} css={css`display:grid;gap:10px;padding:18px;border-radius:${radius.lg};background:#fff;border:1px solid ${color.line};&:hover{border-color:${color.mistDeep};}`}>
      <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>
        <Chip tone="date">{TOPIC[c.topic] ?? "مسابقة"}</Chip>
        <Chip>{KIND[c.kind]}</Chip>
      </div>
      <h2 css={css`font-size:1.15rem;line-height:1.5;`}>{post.title}</h2>
      <p css={css`font-size:.85rem;color:${color.muted};`}>
        {phase === "upcoming" ? `تبدأ بعد ${fmtCountdown(c.startsAt)}` : phase === "active" ? `باقي ${fmtCountdown(c.endsAt)}` : `انتهت ${fmtHijri(c.endsAt)}`}
        {" · "}{fmtNum(c.entriesCount)} مشارك
        {c.announced && c.winners.length > 0 && ` · الفائز: ${c.winners[0].name}`}
      </p>
    </Link>
  );
}
export { TOPIC as COMP_TOPIC, KIND as COMP_KIND };
