import { css } from "@emotion/react";
import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { usePost } from "../lib/data";
import { useSeo } from "../lib/seo";
import { useRecordView } from "../lib/views";
import { Page } from "../components/Shell";
import { PostHeader } from "../components/PostCard";
import { MediaView } from "../components/MediaView";
import { LikeButton, Views, ShareButton, ReportButton } from "../components/Actions";
import { Comments } from "../components/Comments";
import { Protected } from "../components/Protected";
import { ManageLink } from "../components/ManageLink";
import { EmptyState, PostSkeleton } from "../components/ui";
import { fmtHijri, fmtTime } from "../lib/format";
import { color, radius } from "../theme/tokens";

export default function PostPage() {
  const { id } = useParams();
  const { post, state } = usePost(id);
  useRecordView(post);
  useSeo({ title: post?.title || "منشور", description: post?.body?.slice(0, 160)});
  useEffect(() => {
    if (state === "ok" && location.hash === "#comments") setTimeout(() => document.getElementById("comments")?.scrollIntoView({ behavior: "smooth" }), 200);
  }, [state]);

  if (state === "loading") return <Page><PostSkeleton /></Page>;
  if (state !== "ok" || !post) return <Page><EmptyState title="المنشور غير متاح" body="ربما حُذف أو أنه للأعضاء فقط. سجّل دخولك إن كنت من طلاب المدرسة." action={<Link to="/feed" css={css`color:${color.teal};font-weight:700;`}>العودة للموجز</Link>} /></Page>;
  if (post.type === "article") return <Navigate to={`/magazine/${post.id}`} replace />;
  if (post.type === "competition") return <Navigate to={`/competitions/${post.id}`} replace />;

  const discussion = post.type === "discussion";
  return (
    <Page>
      <Link to={discussion ? "/discussions" : "/feed"} css={css`display:inline-flex;gap:6px;align-items:center;color:${color.muted};font-weight:600;font-size:.9rem;margin-bottom:14px;`}>
        <ArrowRight size={16} /> {discussion ? "الحوارات" : "الموجز"}
      </Link>
      <article css={css`background:#fff;border:1px solid ${color.line};border-radius:${radius.lg};padding:18px;display:grid;gap:16px;@media(min-width:720px){padding:26px;}`}>
        <div css={css`display:flex;gap:10px;align-items:flex-start;`}><div css={css`flex:1;min-width:0;`}><PostHeader post={post} /></div><ManageLink post={post} /></div>
        {post.title && <h1 dir="auto" css={css`font-size:clamp(1.35rem,4.5vw,1.85rem);line-height:1.4;`}>{post.title}</h1>}
        {post.body && <p dir="auto" css={css`white-space:pre-line;font-size:1.05rem;line-height:1.9;color:${color.inkSoft};`}>{post.body}</p>}
        <Protected enabled={post.protected === true}><MediaView media={post.media} title={post.title} /></Protected>
        <p css={css`font-size:.8rem;color:${color.muted};`}>نُشر {fmtHijri(post.publishAt)} · {fmtTime(post.publishAt)}</p>
        <footer css={css`display:flex;align-items:center;margin-inline:-8px;border-top:1px solid ${color.line};padding-top:6px;`}>
          <LikeButton post={post} /><Views post={post} /><span css={css`flex:1`} /><ReportButton targetType="post" targetId={post.id} postId={post.id} excerpt={post.title || post.body} /><ShareButton post={post} />
        </footer>
      </article>
      <section id="comments" css={css`margin-top:22px;scroll-margin-top:80px;`}>
        <h2 css={css`font-size:1.1rem;margin-bottom:14px;`}>{discussion ? "آراء الطلاب" : "التعليقات"} <span css={css`color:${color.muted};font-weight:500;`}>({post.counts?.comments ?? 0})</span></h2>
        <Comments post={post} prompt={discussion ? "وش رأيك؟ اكتب مشاركتك…" : "شاركنا رأيك…"} />
      </section>
    </Page>
  );
}
