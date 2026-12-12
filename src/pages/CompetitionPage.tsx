import { css } from "@emotion/react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { usePost } from "../lib/data";
import { useSeo } from "../lib/seo";
import { useRecordView } from "../lib/views";
import { fmtHijri, fmtTime } from "../lib/format";
import { Page } from "../components/Shell";
import { CompetitionEntry } from "../components/CompetitionEntry";
import { MediaView } from "../components/MediaView";
import { Comments } from "../components/Comments";
import { ShareButton } from "../components/Actions";
import { ManageLink } from "../components/ManageLink";
import { Chip, EmptyState, PostSkeleton } from "../components/ui";
import { COMP_KIND, COMP_TOPIC, compHeadline } from "./Competitions";
import { color, radius } from "../theme/tokens";

export default function CompetitionPage() {
  const { id } = useParams();
  const { post, state } = usePost(id);
  useRecordView(post);
  useSeo({ title: post?.title ?? "مسابقة", description: post?.competition?.question });
  if (state === "loading") return <Page><PostSkeleton /></Page>;
  if (state !== "ok" || !post?.competition) return <Page><EmptyState title="المسابقة غير متاحة" action={<Link to="/competitions" css={css`color:${color.teal};font-weight:700;`}>كل المسابقات</Link>} /></Page>;
  const c = post.competition;
  return (
    <Page>
      <Link to="/competitions" css={css`display:inline-flex;gap:6px;align-items:center;color:${color.muted};font-weight:600;font-size:.9rem;margin-bottom:14px;`}><ArrowRight size={16} /> المسابقات</Link>
      <article css={css`background:#fff;border:1px solid ${color.line};border-radius:${radius.lg};padding:20px;display:grid;gap:16px;@media(min-width:720px){padding:28px;}`}>
        <div css={css`display:flex;gap:8px;align-items:center;`}>
          <Chip tone="date">{COMP_TOPIC[c.topic]}</Chip><Chip>{COMP_KIND[c.kind]}</Chip><span css={css`flex:1`} /><ManageLink post={post} /><ShareButton post={post} />
        </div>
        <h1 dir="auto" css={css`font-size:clamp(1.4rem,5vw,1.9rem);line-height:1.45;text-wrap:balance;`}>{compHeadline(post)}</h1>
        {post.body && <p dir="auto" css={css`white-space:pre-line;color:${color.inkSoft};`}>{post.body}</p>}
        <MediaView media={post.media} title={post.title} />
        <div css={css`border-top:1px solid ${color.line};padding-top:16px;`}><CompetitionEntry post={post} compact={compHeadline(post) === c.question} /></div>
        <dl css={css`display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:.85rem;color:${color.muted};margin:0;`}>
          <dt>البداية</dt><dd css={css`margin:0;`}>{fmtHijri(c.startsAt)} – {fmtTime(c.startsAt)}</dd>
          <dt>النهاية</dt><dd css={css`margin:0;`}>{fmtHijri(c.endsAt)} – {fmtTime(c.endsAt)}</dd>
          <dt>الشروط</dt><dd css={css`margin:0;`}>مشاركة واحدة لكل طالب. {c.kind === "quiz" ? "يُسحب الفائز عشوائياً من بين الإجابات الصحيحة بعد انتهاء الوقت." : c.kind === "challenge" ? "تختار لجنة من المعلمين أفضل المشاركات." : "النتيجة حسب أعلى الأصوات."}</dd>
        </dl>
      </article>
      {post.allowComments && <section css={css`margin-top:22px;`}><h2 css={css`font-size:1.1rem;margin-bottom:14px;`}>النقاش</h2><Comments post={post} /></section>}
    </Page>
  );
}
