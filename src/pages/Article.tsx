import { css } from "@emotion/react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useScroll, useSpring } from "motion/react";
import * as Mo from "motion/react-m";
import { usePost } from "../lib/data";
import { useSeo } from "../lib/seo";
import { useRecordView } from "../lib/views";
import { Avatar } from "../components/Avatar";
import { Img } from "../components/MediaView";
import { LikeButton, Views, ShareButton, ReportButton } from "../components/Actions";
import { ManageLink } from "../components/ManageLink";
import { Comments } from "../components/Comments";
import { Protected } from "../components/Protected";
import { EmptyState, Skeleton } from "../components/ui";
import { fmtHijri } from "../lib/format";
import { color, font, radius } from "../theme/tokens";
import type { Block } from "../lib/types";

/** تجربة قراءة هادئة: عمود ضيق، خط نسخ للمتن، تباعد أسطر واسع، وشريط تقدم القراءة. */
export default function Article() {
  const { id } = useParams();
  const { post, state } = usePost(id);
  useRecordView(post);
  useSeo({ title: post?.title, description: (post?.excerpt || post?.body)?.slice(0, 160), });
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 30 });

  if (state === "loading") return <div css={wrap}><Skeleton h={40} w="80%" /><div css={css`height:16px`} /><Skeleton h={300} r={radius.md} /></div>;
  if (state !== "ok" || !post) return <div css={wrap}><EmptyState title="المقال غير متاح" action={<Link to="/magazine" css={css`color:${color.teal};font-weight:700;`}>المجلة</Link>} /></div>;

  const blocks: Block[] = post.blocks?.length ? post.blocks : post.body.split(/\n{2,}/).map((text) => ({ t: "p", text }));
  const cover = post.media?.[0];
  return (
    <>
      <Mo.div aria-hidden style={{ scaleX: progress }} css={css`position:fixed;top:0;inset-inline:0;height:3px;background:${color.teal};transform-origin:right;z-index:70;`} />
      <article css={wrap}>
        <Link to="/magazine" css={css`display:inline-flex;gap:6px;align-items:center;color:${color.muted};font-weight:600;font-size:.9rem;`}><ArrowRight size={16} /> المجلة</Link>
        <header css={css`display:grid;gap:16px;margin:22px 0 26px;`}>
          <h1 css={css`font-size:clamp(1.75rem,6.5vw,2.6rem);line-height:1.35;`}>{post.title}</h1>
          {post.excerpt && <p css={css`font-size:1.15rem;color:${color.muted};line-height:1.8;`}>{post.excerpt}</p>}
          <div css={css`display:flex;gap:12px;align-items:center;`}>
            <Avatar name={post.authorName} role={post.authorRole} size={42} />
            <div css={css`line-height:1.4;`}>
              <p css={css`font-weight:700;`}>{post.authorName}</p>
              <p css={css`font-size:.85rem;color:${color.muted};`}>{post.authorRoleLabel} · {fmtHijri(post.publishAt)} · {post.readMinutes ?? 2} د قراءة</p>
            </div>
          </div>
        </header>
        <Protected enabled={post.protected === true}>
          {cover && <div css={css`border-radius:${radius.md};overflow:hidden;margin-bottom:28px;`}><Img m={cover} eager full /></div>}
          <div css={body}>
            {blocks.map((b, i) => <BlockView key={i} b={b} />)}
          </div>
        </Protected>
        <footer css={css`display:flex;align-items:center;margin:32px -8px 0;padding-top:8px;border-top:1px solid ${color.line};`}>
          <LikeButton post={post} /><Views post={post} /><span css={css`flex:1`} /><ManageLink post={post} /><ReportButton targetType="post" targetId={post.id} postId={post.id} excerpt={post.title || post.body} /><ShareButton post={post} />
        </footer>
        <section id="comments" css={css`margin-top:24px;`}>
          <h2 css={css`font-size:1.1rem;margin-bottom:14px;`}>وش رأيك في المقال؟</h2>
          <Comments post={post} />
        </section>
      </article>
    </>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case "h": return <h2>{b.text}</h2>;
    case "q": return <blockquote><p>{b.text}</p>{b.cite && <cite>{b.cite}</cite>}</blockquote>;
    case "img": return <figure><div css={css`border-radius:${radius.md};overflow:hidden;`}><Img m={{ kind: "image", id: b.id, thumb: b.thumb, w: b.w, h: b.h }} full /></div>{b.caption && <figcaption>{b.caption}</figcaption>}</figure>;
    default: return <p>{b.text}</p>;
  }
}

const wrap = css`max-width:680px;margin:0 auto;padding:22px 18px 0;@media(min-width:720px){padding-top:40px;}`;
const body = css`
  font-family:${font.read}; font-size:1.18rem; line-height:2.05; color:${color.ink};
  & > * + * { margin-top: 1.1em; }
  & p { white-space: pre-line; }
  & h2 { font-family:${font.ui}; font-size:1.4rem; margin-top:1.6em; }
  & blockquote { margin:1.6em 0; padding:4px 22px 4px 0; border-inline-start:3px solid ${color.teal}; font-size:1.3rem; color:${color.tealDeep}; }
  & cite { display:block; font-family:${font.ui}; font-style:normal; font-size:.9rem; color:${color.muted}; margin-top:6px; }
  & figure { margin:1.6em 0; }
  & figcaption { font-family:${font.ui}; font-size:.85rem; color:${color.muted}; text-align:center; margin-top:8px; }
`;
