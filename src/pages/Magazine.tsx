import { css } from "@emotion/react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { useInView, usePostFeed } from "../lib/data";
import { useSeo } from "../lib/seo";
import { fmtHijri } from "../lib/format";
import { Page } from "../components/Shell";
import { Img } from "../components/MediaView";
import { EmptyState, ErrorState, Skeleton } from "../components/ui";
import { color, radius } from "../theme/tokens";
import type { Post } from "../lib/types";

export default function Magazine() {
  useSeo({ title: "مجلة المنذر", description: "مقالات الطلاب والمعلمين، تقارير، قصص نجاح وتغطيات صحفية من متوسطة المنذر." });
  const feed = usePostFeed({ type: "article", pageSize: 10 });
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); });
  const [lead, ...rest] = feed.items;
  return (
    <Page width={880}>
      <header css={css`padding:8px 0 22px;border-bottom:2px solid ${color.ink};margin-bottom:22px;display:flex;align-items:flex-end;justify-content:space-between;gap:12px;`}>
        <div>
          <h1 css={css`font-size:clamp(2.2rem,9vw,3.6rem);line-height:1;font-weight:700;`}>مجلة المنذر</h1>
          <p css={css`color:${color.muted};margin-top:8px;`}>كتابات طلابنا ومعلمينا</p>
        </div>
        <BookOpen size={36} color={color.teal} strokeWidth={1.4} aria-hidden />
      </header>
      {feed.loading && !feed.items.length && <Skeleton h={320} r={radius.lg} />}
      {lead && <Lead post={lead} />}
      <div css={css`display:grid;gap:0;margin-top:10px;@media(min-width:720px){grid-template-columns:1fr 1fr;column-gap:32px;}`}>
        {rest.map((p) => <Row key={p.id} post={p} />)}
      </div>
      {feed.error && <ErrorState message={feed.error} onRetry={feed.reload} />}
      {!feed.loading && !feed.items.length && !feed.error && <EmptyState icon={<BookOpen size={24} />} title="المجلة بانتظار أول مقال" body="عندك مقال؟ سلّمه لمعلم اللغة العربية أو رائد النشاط." />}
      <div ref={sentinel} />
    </Page>
  );
}

function Lead({ post }: { post: Post }) {
  const cover = post.media?.[0];
  return (
    <Link to={`/magazine/${post.id}`} css={css`display:grid;gap:16px;padding-bottom:24px;border-bottom:1px solid ${color.line};@media(min-width:720px){grid-template-columns:1.2fr 1fr;align-items:center;gap:28px;}&:hover h2{color:${color.teal};}`}>
      {cover && <div css={css`border-radius:${radius.md};overflow:hidden;`}><Img m={cover} ratio="4/3" eager /></div>}
      <div css={css`display:grid;gap:10px;`}>
        <h2 css={css`font-size:clamp(1.5rem,5vw,2.1rem);line-height:1.35;transition:color .15s;`}>{post.title}</h2>
        <p css={css`font-family:"Noto Naskh Arabic",serif;font-size:1.08rem;line-height:1.95;color:${color.inkSoft};display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;`}>{post.excerpt || post.body}</p>
        <Byline post={post} />
      </div>
    </Link>
  );
}
function Row({ post }: { post: Post }) {
  const cover = post.media?.[0];
  return (
    <Link to={`/magazine/${post.id}`} css={css`display:grid;grid-template-columns:1fr ${cover ? "88px" : ""};gap:14px;padding:18px 0;border-bottom:1px solid ${color.line};&:hover h3{color:${color.teal};}`}>
      <div css={css`display:grid;gap:6px;align-content:start;`}>
        <h3 css={css`font-size:1.1rem;line-height:1.5;transition:color .15s;`}>{post.title}</h3>
        <Byline post={post} />
      </div>
      {cover && <div css={css`border-radius:${radius.sm};overflow:hidden;`}><Img m={cover} ratio="1/1" /></div>}
    </Link>
  );
}
export function Byline({ post }: { post: Post }) {
  return <p css={css`font-size:.82rem;color:${color.muted};`}>{post.authorName} · {fmtHijri(post.publishAt)} · {post.readMinutes ?? 2} د قراءة</p>;
}
