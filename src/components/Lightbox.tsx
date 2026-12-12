import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Media } from "../lib/types";
import { Protected } from "./Protected";
import { useMediaSrc } from "../lib/media";

export function Lightbox({ items, start, onClose, caption }: { items: Media[]; start: number; onClose: () => void; caption?: string }) {
  const [i, setI] = useState(start);
  const next = () => setI((x) => (x + 1) % items.length);
  const prev = () => setI((x) => (x - 1 + items.length) % items.length);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") next(); if (e.key === "ArrowRight") prev(); };
    document.addEventListener("keydown", k); document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  });
  let x0 = 0;
  const m = items[i];
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="عارض الصور" css={css`position:fixed;inset:0;z-index:150;background:rgba(10,24,23,.96);display:grid;grid-template-rows:auto 1fr auto;color:#fff;`}
      onTouchStart={(e) => (x0 = e.touches[0].clientX)} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) (dx < 0 ? next : prev)(); }}>
      <div css={css`display:flex;justify-content:space-between;align-items:center;padding:12px 16px;`}>
        <span css={css`font-size:.9rem;opacity:.8;`}>{i + 1} / {items.length}</span>
        <button onClick={onClose} aria-label="إغلاق" css={nav}><X /></button>
      </div>
      <div css={css`display:grid;place-items:center;padding:0 8px;min-height:0;`}>
        <Protected>
          <Full id={m.id} alt={m.alt} />
        </Protected>
      </div>
      <div css={css`display:flex;justify-content:center;gap:16px;align-items:center;padding:12px 16px calc(12px + var(--safe-bottom));`}>
        {items.length > 1 && <button onClick={prev} aria-label="السابقة" css={nav}><ChevronRight /></button>}
        {caption && <p css={css`flex:1;text-align:center;font-size:.9rem;opacity:.85;`}>{caption}</p>}
        {items.length > 1 && <button onClick={next} aria-label="التالية" css={nav}><ChevronLeft /></button>}
      </div>
    </div>,
    document.body,
  );
}
const nav = css`display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;`;

function Full({ id, alt }: { id?: string; alt?: string }) {
  const { src } = useMediaSrc(id);
  return src ? <img src={src} alt={alt ?? ""} draggable={false} css={css`max-width:100%;max-height:calc(100dvh - 150px);object-fit:contain;`} />
    : <div css={css`width:min(80vw,480px);aspect-ratio:4/3;border-radius:12px;background:rgba(255,255,255,.08);`} />;
}
