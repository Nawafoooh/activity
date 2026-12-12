import { css } from "@emotion/react";
import { useState } from "react";
import { ImageOff, Play } from "lucide-react";
import type { Media } from "../lib/types";
import { useMediaSrc, ytEmbed, ytPoster } from "../lib/media";
import { useInView } from "../lib/data";
import { color, radius } from "../theme/tokens";
import { Lightbox } from "./Lightbox";

export const mediaKey = (m: Media, i = 0) => m.id ?? m.yt ?? String(i);

/**
 * صورة محفوظة في المنصة. تُحمَّل عند اقترابها من الشاشة فقط.
 * full: النسخة الأصلية (≤1280px) بدل المصغرة — للصور الكبيرة الوحيدة.
 */
export function Img({ m, ratio, eager, fill, full }: { m: Media; sizes?: string; ratio?: string; eager?: boolean; fill?: boolean; full?: boolean }) {
  const [near, setNear] = useState(!!eager);
  const ref = useInView<HTMLDivElement>(() => setNear(true));
  const isVideo = m.kind === "video";
  const { src: stored, failed } = useMediaSrc(isVideo ? null : full ? m.id : m.thumb ?? m.id, near);
  const src = isVideo && m.yt ? ytPoster(m.yt) : stored;
  const [loaded, setLoaded] = useState(false);
  return (
    <div ref={ref} css={css`position:${fill ? "absolute" : "relative"};${fill ? "inset:0;" : ""}overflow:hidden;background:${color.mist};aspect-ratio:${fill ? "auto" : ratio ?? (m.w && m.h ? `${m.w}/${m.h}` : "4/3")};`}>
      {src && (
        <img src={src} alt={m.alt ?? ""} decoding="async" {...(eager ? { fetchPriority: "high" as const } : {})}
          width={m.w} height={m.h} onLoad={() => setLoaded(true)} draggable={false}
          css={css`width:100%;height:100%;object-fit:cover;opacity:${loaded ? 1 : 0};transition:opacity .35s;`} />
      )}
      {failed && <span css={css`position:absolute;inset:0;display:grid;place-items:center;color:${color.muted};`}><ImageOff size={22} aria-label="تعذر تحميل الصورة" /></span>}
    </div>
  );
}

/** عرض وسائط المنشور: صورة، ألبوم (شبكة)، أو فيديو لا يُحمّل حتى يضغط المستخدم. */
export function MediaView({ media, title }: { media: Media[]; title: string }) {
  const [lb, setLb] = useState<number | null>(null);
  if (!media?.length) return null;
  const video = media.find((m) => m.kind === "video" && m.yt);
  if (video) return <InlineVideo m={video} title={title} />;

  const imgs = media.filter((m) => m.kind === "image");
  const shown = imgs.slice(0, 4);
  const extra = imgs.length - shown.length;
  const grid = shown.length === 1 ? "1fr" : "1fr 1fr";
  return (
    <>
      <div css={css`display:grid;grid-template-columns:${grid};gap:3px;border-radius:${radius.md};overflow:hidden;`}>
        {shown.map((m, i) => (
          <button key={mediaKey(m, i)} onClick={() => setLb(i)} aria-label={`عرض الصورة ${i + 1} من ${imgs.length}`}
            css={css`position:relative;border:0;padding:0;background:none;display:block;${shown.length === 3 && i === 0 ? "grid-row:span 2;" : ""}`}>
            <Img m={m} full={shown.length === 1} ratio={shown.length === 1 ? (m.w && m.h && m.h > m.w * 1.25 ? "4/5" : undefined) : shown.length === 3 && i === 0 ? "1/2" : "1/1"} />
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

/** مقطع يوتيوب: الغلاف فقط حتى يضغط المستخدم، ثم مشغّل youtube-nocookie داخل المنصة. */
export function InlineVideo({ m, title }: { m: Media; title: string }) {
  const [play, setPlay] = useState(false);
  const tall = m.w && m.h ? m.h > m.w : true;
  const ratio = m.w && m.h ? `${m.w}/${m.h}` : tall ? "9/16" : "16/9";
  return (
    <div css={css`border-radius:${radius.md};overflow:hidden;background:${color.ink};max-height:${tall ? "600px" : "none"};aspect-ratio:${ratio};margin-inline:auto;width:${tall ? "min(100%, 340px)" : "100%"};`}>
      {play ? (
        <iframe src={ytEmbed(m.yt!, { autoplay: true })} title={title} allow="autoplay; encrypted-media; fullscreen" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" css={css`width:100%;height:100%;border:0;`} />
      ) : (
        <button onClick={() => setPlay(true)} aria-label={`تشغيل الفيديو: ${title}`} css={css`position:relative;display:block;width:100%;height:100%;border:0;padding:0;background:none;`}>
          <img src={ytPoster(m.yt!)} alt="" loading="lazy" css={css`width:100%;height:100%;object-fit:cover;`} />
          <span css={css`position:absolute;inset:0;display:grid;place-items:center;`}>
            <span css={css`display:grid;place-items:center;width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.92);color:${color.teal};`}><Play size={26} fill="currentColor" /></span>
          </span>
        </button>
      )}
    </div>
  );
}
