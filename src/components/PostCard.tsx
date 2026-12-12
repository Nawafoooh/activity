import { css } from "@emotion/react";
import { Link, useNavigate } from "react-router-dom";
import { Megaphone, Trophy, MessagesSquare, BookOpen, Users } from "lucide-react";
import type { Post } from "../lib/types";
import { TYPE_LABEL } from "../lib/roles";
import { fmtRelative } from "../lib/format";
import { Avatar } from "./Avatar";
import { Img, MediaView } from "./MediaView";
import { LikeButton, CommentCount, Views, ShareButton } from "./Actions";
import { Protected } from "./Protected";
import { color, radius } from "../theme/tokens";

export function postLink(p: Pick<Post, "id" | "type">) {
  if (p.type === "article") return `/magazine/${p.id}`;
  if (p.type === "competition") return `/competitions/${p.id}`;
  if (p.type === "video") return `/shorts?v=${p.id}`;
  return `/p/${p.id}`;
}

export function PostHeader({ post }: { post: Post }) {
  return (
    <header css={css`display:flex;align-items:center;gap:11px;`}>
      <Avatar name={post.authorName} role={post.authorRole} size={40} />
      <div css={css`flex:1;min-width:0;line-height:1.35;`}>
        <p css={css`font-weight:700;font-size:.93rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`}>{post.authorName}</p>
        <p css={css`font-size:.78rem;color:${color.muted};`}>
          {post.authorRoleLabel} · <time dateTime={post.publishAt?.toDate().toISOString()}>{fmtRelative(post.publishAt)}</time>
          {post.visibility === "members" && <> · <Users size={12} aria-label="للأعضاء فقط" css={css`vertical-align:-1px;`} /></>}
        </p>
      </div>
      <TypeTag type={post.type} />
    </header>
  );
}

export function TypeTag({ type }: { type: Post["type"] }) {
  const tone = type === "achievement" || type === "competition" ? { bg: color.dateWash, fg: color.date } : type === "announcement" ? { bg: "#FBEDE6", fg: "#9A4A2C" } : { bg: color.mist, fg: color.tealDeep };
  return <span css={css`font-size:.72rem;font-weight:700;padding:3px 10px;border-radius:${radius.pill};background:${tone.bg};color:${tone.fg};white-space:nowrap;`}>{TYPE_LABEL[type]}</span>;
}

/** بطاقة المنشور في الموجز — تتكيف مع نوع المحتوى. */
export function PostCard({ post }: { post: Post }) {
  const nav = useNavigate();
  const href = postLink(post);
  const body = post.excerpt || post.body;

  const special = post.type === "announcement" ? { icon: <Megaphone size={18} />, bg: "#FDF6F2", border: "#F1DDD2" }
    : post.type === "achievement" ? { icon: <Trophy size={18} />, bg: "#FCF8F0", border: "#EEDFC2" }
    : null;

  return (
    <article css={css`
      background:${special?.bg ?? color.white}; border:1px solid ${special?.border ?? color.line}; border-radius:${radius.lg};
      padding:16px 16px 6px; display:grid; gap:12px; content-visibility:auto; contain-intrinsic-size: 1px 420px;
      @media (min-width:720px){ padding:20px 20px 8px; }
    `}>
      <PostHeader post={post} />
      <Link to={href} css={css`display:grid;gap:6px;&:hover h3{color:${color.teal};}`}>
        {post.title && <h3 dir="auto" css={css`font-size:1.12rem;line-height:1.45;transition:color .15s;`}>{post.title}</h3>}
        {body && post.type !== "article" && (
          <p dir="auto" css={css`color:${color.inkSoft};white-space:pre-line;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;`}>{body}</p>
        )}
      </Link>

      {post.type === "article" && <ArticleTeaser post={post} />}
      {post.type === "discussion" && (
        <button onClick={() => nav(href)} css={css`display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:${radius.md};border:1px dashed ${color.mistDeep};background:${color.paper};color:${color.tealDeep};font-weight:600;text-align:start;`}>
          <MessagesSquare size={18} aria-hidden /> وش رأيك؟ شارك في الحوار
        </button>
      )}
      {post.type === "competition" && post.competition && (
        <Link to={href} css={css`display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:${radius.md};background:${color.dateWash};color:${color.date};font-weight:700;`}>
          <Trophy size={18} aria-hidden /> {post.competition.question}
        </Link>
      )}
      {post.type !== "article" && post.media?.length > 0 && (
        <Protected enabled={post.protected === true}><MediaView media={post.media} title={post.title} /></Protected>
      )}

      <footer css={css`display:flex;align-items:center;margin-inline:-8px;`}>
        <LikeButton post={post} />
        <CommentCount post={post} onClick={() => nav(href + (href.includes("?") ? "" : "#comments"))} />
        <Views post={post} />
        <span css={css`flex:1;`} />
        <ShareButton post={post} />
      </footer>
    </article>
  );
}

function ArticleTeaser({ post }: { post: Post }) {
  const cover = post.media?.[0];
  return (
    <Link to={`/magazine/${post.id}`} css={css`display:grid;grid-template-columns:1fr ${cover ? "96px" : ""};gap:14px;align-items:center;padding:12px;border-radius:${radius.md};background:${color.paper};`}>
      <div css={css`display:grid;gap:4px;`}>
        <p css={css`font-family:"Noto Naskh Arabic",serif;color:${color.inkSoft};display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;line-height:1.9;`}>{post.excerpt || post.body}</p>
        <span css={css`display:inline-flex;gap:6px;align-items:center;font-size:.8rem;color:${color.teal};font-weight:600;`}><BookOpen size={14} /> اقرأ المقال · {post.readMinutes ?? 2} د قراءة</span>
      </div>
      {cover && <div css={css`width:96px;border-radius:${radius.sm};overflow:hidden;`}><Img m={cover} ratio="1/1" /></div>}
    </Link>
  );
}
