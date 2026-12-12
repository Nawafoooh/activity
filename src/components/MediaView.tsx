import { css } from "@emotion/react";
import { useState } from "react";
import { Play } from "lucide-react";
import type { Media } from "../lib/types";
import { color, radius } from "../theme/tokens";
import { Lightbox } from "./Lightbox";

export function Img({ m, sizes, ratio, eager, fill }: { m: Media; sizes?: string; ratio?: string; eager?: boolean; fill?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div css={css`position:${fill ? "absolute" : "relative"};${fill ? "inset:0;" : ""}overflow:hidden;background:${color.mist};aspect-ratio:${fill ? "auto" : ratio ?? (m.w && m.h ? `${m.w}/${m.h}` : "4/3")};`}>
      <img
        src={m.kind === "video" ? m.poster : m.thumb ?? m.url} alt={m.alt ?? ""} loading={eager ? "eager" : "lazy"} decoding="async"
        srcSet={m.kind === "image" && m.thumb ? `${m.thumb} 720w, ${m.url} ${m.w ?? 1920}w` : undefined}
        sizes={sizes ?? "(min-width: 720px) 680px, 100vw"} {...(eager ? { fetchPriority: "high" as const } : {})}
        width={m.w} height={m.h} onLoad={() => setLoaded(true)} draggable={false}
        css={css`width:100%;height:100%;object-fit:cover;opacity:${loaded ? 1 : 0};transition:opacity .35s;`}
      />
    </div>
  );
}

/** عرض وسائط المنشور: صورة، ألبوم (شبكة)، أو فيديو لا يُحمّل حتى يضغط المستخدم. */
export function MediaView({ media, title }: { media: Media[]; title: string }) {
  const [lb, setLb] = useState<number | null>(null);
  if (!media?.length) return null;
  const video = media.find((m) => m.kind === "video");
  if (video) return <InlineVideo m={video} title={title} />;

  const imgs = media.filter((m) => m.kind === "image");
  const shown = imgs.slice(0, 4);
  const extra = imgs.length - shown.length;
  const grid = shown.length === 1 ? "1fr" : "1fr 1fr";
  return (
    <>
      <div css={css`display:grid;grid-template-columns:${grid};gap:3px;border-radius:${radius.md};overflow:hidden;`}>
        {shown.map((m, i) => (
          <button key={m.path} onClick={() => setLb(i)} aria-label={`عرض الصورة ${i + 1} من ${imgs.length}`}
            css={css`position:relative;border:0;padding:0;background:none;display:block;${shown.length === 3 && i === 0 ? "grid-row:span 2;" : ""}`}>
            <Img m={m} ratio={shown.length === 1 ? (m.w && m.h && m.h > m.w * 1.25 ? "4/5" : undefined) : shown.length === 3 && i === 0 ? "1/2" : "1/1"} />
            {extra > 0 && i === 3 && (
              <span css={css`position:absolute;inset:0;display:grid;place-items:center;background:rgba(18,48,47,.55);color:#fff;font-size:1.4rem;font-weight:700;`}>+{extra}</span>
            )}
          </button>
        ))}
      </div>
      {lb !== null && <Lightbox items={imgs} start={lb} onClose={() => setLb(null)} />}
    </>
  );
}

function InlineVideo({ m, title }: { m: Media; title: string }) {
  const [play, setPlay] = useState(false);
  const ratio = m.w && m.h ? `${m.w}/${m.h}` : "9/16";
  const tall = m.h && m.w ? m.h > m.w : true;
  return (
    <div css={css`border-radius:${radius.md};overflow:hidden;background:${color.ink};max-height:${tall ? "560px" : "none"};aspect-ratio:${ratio};margin-inline:auto;width:${tall ? "min(100%, 340px)" : "100%"};`}>
      {play ? (
        <video src={m.url} poster={m.poster} controls autoPlay playsInline controlsList="nodownload noplaybackrate" disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()} css={css`width:100%;height:100%;object-fit:contain;`} />
      ) : (
        <button onClick={() => setPlay(true)} aria-label={`تشغيل الفيديو: ${title}`} css={css`position:relative;display:block;width:100%;height:100%;border:0;padding:0;background:none;`}>
          {m.poster && <img src={m.poster} alt="" loading="lazy" css={css`width:100%;height:100%;object-fit:cover;`} />}
          <span css={css`position:absolute;inset:0;display:grid;place-items:center;`}>
            <span css={css`display:grid;place-items:center;width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.92);color:${color.teal};`}><Play size={26} fill="currentColor" /></span>
          </span>
          {m.duration && <span css={css`position:absolute;bottom:10px;inset-inline-start:10px;background:rgba(0,0,0,.6);color:#fff;font-size:.75rem;padding:2px 8px;border-radius:99px;`}>{Math.floor(m.duration / 60)}:{String(m.duration % 60).padStart(2, "0")}</span>}
        </button>
      )}
    </div>
  );
}
