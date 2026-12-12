import { css } from "@emotion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Volume2, VolumeX, MessageCircle, Play, PlaySquare } from "lucide-react";
import { ytEmbed, ytPoster } from "../lib/media";
import { useInView, usePost, usePostFeed } from "../lib/data";
import { useSeo } from "../lib/seo";
import { recordViewOnce } from "../lib/views";
import { LikeButton, ShareButton } from "../components/Actions";
import { Comments } from "../components/Comments";
import { Sheet, EmptyState, ErrorState } from "../components/ui";
import { Protected } from "../components/Protected";
import { color } from "../theme/tokens";
import type { Post } from "../lib/types";
import { fmtNum } from "../lib/format";

/**
 * عارض عمودي 9:16 بنظام snap. يُشغَّل المقطع الظاهر فقط ويتوقف عند الخروج،
 * ولا يُحمّل إلا المقطع الحالي والتالي (preload=none للباقي) لتوفير البيانات.
 */
export default function Shorts() {
  useSeo({ title: "مقاطع قصيرة", description: "مقاطع قصيرة من أنشطة متوسطة المنذر." });
  const [sp] = useSearchParams();
  const startId = sp.get("v");
  const feed = usePostFeed({ type: "video", pageSize: 6 });
  const { post: pinned } = usePost(startId ?? undefined);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [commentsFor, setCommentsFor] = useState<Post | null>(null);

  const list = pinned && pinned.type === "video" ? [pinned, ...feed.items.filter((p) => p.id !== pinned.id)] : feed.items;
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); }, "1200px");

  return (
    <div css={css`position:relative;height:calc(100dvh - var(--nav-h) - var(--safe-bottom));background:#000;@media(min-width:1040px){height:100dvh;}`}>
      <Link to="/" aria-label="رجوع" css={css`position:absolute;top:calc(12px + env(safe-area-inset-top));inset-inline-start:12px;z-index:5;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:rgba(0,0,0,.35);color:#fff;`}><ArrowRight size={20} /></Link>
      <button onClick={() => setMuted((m) => !m)} aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"} css={css`position:absolute;top:calc(12px + env(safe-area-inset-top));inset-inline-end:12px;z-index:5;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.35);color:#fff;`}>
        {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
      </button>
      <div css={css`height:100%;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none;&::-webkit-scrollbar{display:none;}`}>
        {list.map((p, i) => (
          <Short key={p.id} post={p} index={i} active={i === active} near={Math.abs(i - active) <= 1} muted={muted}
            onActive={() => setActive(i)} onComments={() => setCommentsFor(p)} />
        ))}
        {feed.error && <div css={css`padding:40px 16px;`}><ErrorState message={feed.error} onRetry={feed.reload} /></div>}
        {!feed.loading && list.length === 0 && !feed.error && (
          <div css={css`height:100%;display:grid;place-items:center;color:#fff;`}><EmptyState icon={<PlaySquare size={24} />} title="ما فيه مقاطع للحين" /></div>
        )}
        <div ref={sentinel} css={css`height:1px;`} />
      </div>
      <Sheet open={!!commentsFor} onClose={() => setCommentsFor(null)} title="التعليقات">
        {commentsFor && <Comments post={commentsFor} />}
      </Sheet>
    </div>
  );
}

function Short({ post, active, near, muted, onActive, onComments }: { post: Post; index: number; active: boolean; near: boolean; muted: boolean; onActive: () => void; onComments: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [paused, setPaused] = useState(false);
  const m = post.media.find((x) => x.kind === "video" && x.yt);
  // أوامر مشغّل يوتيوب عبر postMessage (enablejsapi=1)
  const cmd = (func: string) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "https://www.youtube-nocookie.com");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.intersectionRatio > 0.6 && onActive(), { threshold: [0.6] });
    io.observe(el);
    return () => io.disconnect();
  }, [onActive]);

  useEffect(() => { if (active) recordViewOnce(post.id); else setPaused(false); }, [active, post.id]);
  useEffect(() => { cmd(paused ? "pauseVideo" : "playVideo"); }, [paused]);
  useEffect(() => { cmd(muted ? "mute" : "unMute"); }, [muted]);

  return (
    <section ref={ref} aria-label={post.title} css={css`position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;display:grid;place-items:center;overflow:hidden;`}>
      <Protected enabled={post.protected === true} label="المقطع">
        <div css={css`position:relative;height:100%;aspect-ratio:9/16;max-width:100vw;`}>
          {m && near && <img src={ytPoster(m.yt!)} alt="" css={css`position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;`} />}
          {m && active && (
            // يُركَّب المشغّل للمقطع الظاهر فقط: الخروج منه يوقفه ويحرر الذاكرة
            <iframe ref={frame} src={ytEmbed(m.yt!, { autoplay: true, mute: true, loop: true }) + "&controls=0&disablekb=1&fs=0"} title={post.title}
              allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => { cmd(muted ? "mute" : "unMute"); }}
              css={css`position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;`} />
          )}
          <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "تشغيل" : "إيقاف مؤقت"} css={css`position:absolute;inset:0;border:0;background:none;`} />
          {paused && <span aria-hidden css={css`position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:#fff;opacity:.9;`}><Play size={56} fill="currentColor" /></span>}
        </div>
      </Protected>
      <div css={css`position:absolute;inset-inline:0;bottom:0;padding:60px 16px 18px;background:linear-gradient(to top, rgba(0,0,0,.75), transparent);color:#fff;display:flex;align-items:flex-end;gap:12px;pointer-events:none;`}>
        <div css={css`flex:1;min-width:0;display:grid;gap:4px;pointer-events:auto;`}>
          <p css={css`font-weight:700;font-size:.9rem;`}>{post.authorName} <span css={css`font-weight:500;opacity:.8;`}>· {post.authorRoleLabel}</span></p>
          <h2 css={css`font-size:1.02rem;font-weight:600;`}>{post.title}</h2>
          {post.body && <p css={css`font-size:.88rem;opacity:.9;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;`}>{post.body}</p>}
          <p css={css`font-size:.75rem;opacity:.7;`}>{fmtNum(post.counts?.views)} مشاهدة</p>
        </div>
        <div css={css`display:grid;gap:6px;pointer-events:auto;`}>
          <LikeButton post={post} dark />
          <button onClick={onComments} aria-label="التعليقات" css={css`display:flex;flex-direction:column;align-items:center;gap:2px;border:0;background:none;color:#fff;font-size:.78rem;font-weight:600;padding:8px;`}>
            <MessageCircle size={28} strokeWidth={1.8} /> {fmtNum(post.counts?.comments)}
          </button>
          <ShareButton post={post} dark />
        </div>
      </div>
      {!m && <p css={css`color:${color.muted};`}>المقطع غير متاح</p>}
    </section>
  );
}
