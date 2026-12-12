import { css, keyframes } from "@emotion/react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import * as Mo from "motion/react-m";
import { AlertCircle, Loader2, X } from "lucide-react";
import { color, ease, radius } from "../theme/tokens";

// ---------- Button ----------
type Variant = "primary" | "secondary" | "ghost" | "danger" | "quiet";
const variants: Record<Variant, string> = {
  primary: `background:${color.teal};color:#fff;border-color:${color.teal};&:hover:not(:disabled){background:${color.tealDeep};}`,
  secondary: `background:${color.white};color:${color.ink};border-color:${color.line};&:hover:not(:disabled){border-color:${color.mistDeep};background:${color.mist};}`,
  ghost: `background:transparent;color:${color.teal};border-color:transparent;&:hover:not(:disabled){background:${color.mist};}`,
  quiet: `background:${color.mist};color:${color.tealDeep};border-color:transparent;&:hover:not(:disabled){background:${color.mistDeep};}`,
  danger: `background:${color.dangerWash};color:${color.danger};border-color:transparent;&:hover:not(:disabled){background:#F6D9D2;}`,
};
export function Button({ variant = "primary", size = "md", loading, children, block, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; block?: boolean }) {
  const pad = size === "sm" ? "6px 14px" : size === "lg" ? "13px 24px" : "10px 18px";
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      css={css`
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        padding: ${pad}; border-radius: ${radius.pill}; border: 1px solid; font-weight: 600;
        font-size: ${size === "sm" ? "0.85rem" : "0.95rem"}; min-height: ${size === "sm" ? 34 : 44}px;
        transition: background .18s, border-color .18s, transform .12s; white-space: nowrap;
        width: ${block ? "100%" : "auto"};
        &:active:not(:disabled) { transform: scale(0.97); }
        &:disabled { opacity: .55; cursor: not-allowed; }
        ${variants[variant]}
      `}
    >
      {loading && <Loader2 size={16} css={spin} aria-hidden />}
      {children}
    </button>
  );
}
const rot = keyframes`to { transform: rotate(360deg); }`;
export const spin = css`animation: ${rot} .8s linear infinite;`;

export function IconButton({ label, children, active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      aria-label={label} title={label} {...rest}
      css={css`
        display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: ${radius.pill};
        border: 0; background: ${active ? color.mist : "transparent"}; color: ${active ? color.teal : color.inkSoft};
        transition: background .15s, color .15s;
        &:hover { background: ${color.mist}; color: ${color.teal}; }
      `}
    >{children}</button>
  );
}

// ---------- Chip / Tag ----------
export function Chip({ children, active, onClick, tone = "default" }: { children: ReactNode; active?: boolean; onClick?: () => void; tone?: "default" | "date" }) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      {...(onClick ? { type: "button", "aria-pressed": active } : {})}
      css={css`
        display: inline-flex; align-items: center; gap: 6px; padding: ${onClick ? "7px 14px" : "2px 10px"};
        border-radius: ${radius.pill}; font-size: ${onClick ? "0.88rem" : "0.75rem"}; font-weight: 600; white-space: nowrap;
        border: 1px solid ${active ? color.ink : onClick ? color.line : "transparent"};
        background: ${active ? color.ink : tone === "date" ? color.dateWash : onClick ? color.white : color.mist};
        color: ${active ? "#fff" : tone === "date" ? color.date : color.tealDeep};
        transition: background .15s, color .15s, border-color .15s;
      `}
    >{children}</Tag>
  );
}

// ---------- Skeleton ----------
const shimmer = keyframes`0%{background-position: 100% 0} 100%{background-position: -100% 0}`;
export function Skeleton({ h = 16, w = "100%", r = radius.sm, style }: { h?: number | string; w?: number | string; r?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden style={style} css={css`
      display: block; height: ${typeof h === "number" ? `${h}px` : h}; width: ${typeof w === "number" ? `${w}px` : w}; border-radius: ${r};
      background: linear-gradient(90deg, ${color.mist} 25%, #F1F7F5 50%, ${color.mist} 75%); background-size: 200% 100%;
      animation: ${shimmer} 1.4s ease-in-out infinite;
    `} />
  );
}
export function PostSkeleton() {
  return (
    <div css={card} aria-busy="true" aria-label="جارٍ التحميل">
      <div css={css`display:flex;gap:12px;align-items:center;margin-bottom:14px;`}>
        <Skeleton h={40} w={40} r="50%" /><div css={css`flex:1;display:grid;gap:6px;`}><Skeleton h={12} w="40%" /><Skeleton h={10} w="25%" /></div>
      </div>
      <Skeleton h={18} w="80%" /><div css={css`height:8px`} /><Skeleton h={12} /><div css={css`height:6px`} /><Skeleton h={12} w="60%" />
      <div css={css`height:14px`} /><Skeleton h={200} r={radius.md} />
    </div>
  );
}

export const card = css`
  background: ${color.white}; border: 1px solid ${color.line}; border-radius: ${radius.lg}; padding: 18px;
`;

// ---------- States ----------
export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div css={css`text-align: center; padding: 48px 20px; color: ${color.muted}; display: grid; justify-items: center; gap: 10px;`}>
      {icon && <span css={css`display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:${color.mist};color:${color.teal};`}>{icon}</span>}
      <h3 css={css`color: ${color.ink}; font-size: 1.05rem;`}>{title}</h3>
      {body && <p css={css`max-width: 34ch;`}>{body}</p>}
      {action}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" css={css`display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:${radius.md};background:${color.dangerWash};color:${color.danger};`}>
      <AlertCircle size={20} aria-hidden css={css`flex-shrink:0;margin-top:2px;`} />
      <div css={css`flex:1;`}>
        <p css={css`font-weight:600;`}>{message}</p>
        {onRetry && <button onClick={onRetry} css={css`margin-top:6px;border:0;background:none;padding:0;color:inherit;text-decoration:underline;font-weight:600;`}>إعادة المحاولة</button>}
      </div>
    </div>
  );
}

// ---------- Sheet (bottom sheet on mobile, dialog on desktop) ----------
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.focus(), 30);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div css={css`position:fixed;inset:0;z-index:100;display:flex;align-items:flex-end;justify-content:center;@media(min-width:720px){align-items:center;}`}>
          <Mo.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
            css={css`position:absolute;inset:0;background:rgba(18,48,47,.42);`} />
          <Mo.div
            ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.28, ease }}
            css={css`
              position: relative; width: 100%; max-width: ${wide ? 720 : 480}px; max-height: 88dvh; overflow: auto;
              background: ${color.white}; border-radius: ${radius.lg} ${radius.lg} 0 0; padding: 8px 20px calc(20px + var(--safe-bottom));
              outline: none;
              @media (min-width: 720px) { border-radius: ${radius.lg}; padding-bottom: 22px; }
            `}
          >
            <div css={css`position:sticky;top:0;background:${color.white};display:flex;align-items:center;justify-content:space-between;padding:10px 0 12px;z-index:1;`}>
              <h2 css={css`font-size:1.1rem;`}>{title}</h2>
              <IconButton label="إغلاق" onClick={onClose}><X size={20} /></IconButton>
            </div>
            {children}
          </Mo.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------- Toast ----------
interface Toast { id: number; text: string; tone: "ok" | "error" }
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" css={css`position:fixed;inset-inline:0;bottom:calc(var(--nav-h) + 16px + var(--safe-bottom));display:grid;justify-items:center;gap:8px;z-index:200;pointer-events:none;@media(min-width:1040px){bottom:24px;}`}>
        <AnimatePresence>
          {items.map((t) => (
            <Mo.div key={t.id} initial={{ opacity: 0, y: 12, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
              css={css`pointer-events:auto;max-width:min(92vw,420px);padding:11px 18px;border-radius:${radius.pill};font-weight:600;font-size:.92rem;
                background:${t.tone === "error" ? color.danger : color.ink};color:#fff;box-shadow:0 8px 24px rgba(18,48,47,.18);`}>
              {t.text}
            </Mo.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Field ----------
export const inputCss = css`
  width: 100%; padding: 12px 14px; border: 1px solid ${color.line}; border-radius: ${radius.md}; background: ${color.white};
  font-size: 1rem; transition: border-color .15s, box-shadow .15s; min-height: 46px;
  &:focus { outline: none; border-color: ${color.teal}; box-shadow: 0 0 0 3px ${color.mist}; }
  &::placeholder { color: #9AABA8; }
`;
export function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string | null; children: ReactNode; id: string }) {
  return (
    <div css={css`display:grid;gap:6px;`}>
      <label htmlFor={id} css={css`font-weight:600;font-size:.92rem;`}>{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} css={css`font-size:.8rem;color:${color.muted};`}>{hint}</p>}
      {error && <p role="alert" css={css`font-size:.82rem;color:${color.danger};font-weight:600;`}>{error}</p>}
    </div>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div css={css`display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 12px;`}>
      <h2 css={css`font-size:1.2rem;`}>{title}</h2>
      {action && <div css={css`font-size:.9rem;font-weight:600;color:${color.teal};`}>{action}</div>}
    </div>
  );
}
