import { css } from "@emotion/react";
import { Link } from "react-router-dom";
import { MessagesSquare, ChevronLeft } from "lucide-react";
import { useInView, usePostFeed } from "../lib/data";
import { useSeo } from "../lib/seo";
import { fmtNum, fmtRelative } from "../lib/format";
import { Page, PageTitle } from "../components/Shell";
import { EmptyState, ErrorState, Skeleton } from "../components/ui";
import { color, radius } from "../theme/tokens";

export default function Discussions() {
  useSeo({ title: "الحوارات الطلابية", description: "مساحة حوار ونقاش لطلاب متوسطة المنذر بإشراف المعلمين." });
  const feed = usePostFeed({ type: "discussion", pageSize: 12 });
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); });
  return (
    <Page>
      <PageTitle title="الحوارات" sub="أسئلة يطرحها المعلمون والإدارة، وننتظر مشاركتك. كل المشاركات تمر بمراجعة المشرفين." />
      <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:12px;`}>
        {feed.items.map((p) => (
          <li key={p.id}>
            <Link to={`/p/${p.id}`} css={css`display:grid;gap:10px;padding:18px;border-radius:${radius.lg};background:#fff;border:1px solid ${color.line};&:hover{border-color:${color.mistDeep};}`}>
              <span css={css`font-size:.8rem;color:${color.muted};`}>طرحه {p.authorName} · {fmtRelative(p.publishAt)}</span>
              <h2 css={css`font-size:1.2rem;line-height:1.5;`}>{p.title}</h2>
              {p.body && <p css={css`color:${color.inkSoft};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;`}>{p.body}</p>}
              <span css={css`display:flex;align-items:center;gap:8px;color:${color.teal};font-weight:700;font-size:.9rem;`}>
                <MessagesSquare size={17} /> {fmtNum(p.counts?.comments)} مشاركة
                <span css={css`flex:1;`} />
                {p.allowComments === false ? <span css={css`color:${color.muted};font-weight:500;`}>مغلق</span> : <>شارك برأيك <ChevronLeft size={16} /></>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {feed.loading && <div css={css`display:grid;gap:12px;margin-top:12px;`}><Skeleton h={150} r={radius.lg} /><Skeleton h={150} r={radius.lg} /></div>}
      {feed.error && <ErrorState message={feed.error} onRetry={feed.reload} />}
      {!feed.loading && !feed.items.length && !feed.error && <EmptyState icon={<MessagesSquare size={24} />} title="ما فيه حوارات مفتوحة" body="أول ما يطرح معلم سؤالاً للنقاش بيظهر هنا." />}
      <div ref={sentinel} />
    </Page>
  );
}
