import { css } from "@emotion/react";
import type { ReactNode } from "react";
import { color, radius } from "../theme/tokens";

export function AdminTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <header css={css`display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:20px;`}>
      <div><h1 css={css`font-size:1.5rem;`}>{title}</h1>{sub && <p css={css`color:${color.muted};margin-top:2px;`}>{sub}</p>}</div>
      {action}
    </header>
  );
}
export const panel = css`background:#fff;border:1px solid ${color.line};border-radius:${radius.lg};padding:18px;`;
export const table = css`
  width:100%;border-collapse:collapse;font-size:.9rem;
  & th { text-align:start;font-weight:600;color:${color.muted};font-size:.8rem;padding:8px 10px;border-bottom:1px solid ${color.line}; }
  & td { padding:10px;border-bottom:1px solid ${color.line};vertical-align:middle; }
  & tr:last-child td { border-bottom:0; }
`;
export const scrollX = css`overflow-x:auto;margin:0 -18px;padding:0 18px;`;
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label css={css`display:flex;gap:12px;align-items:flex-start;cursor:pointer;padding:6px 0;`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} css={css`position:absolute;opacity:0;&:focus-visible + span{outline:2px solid ${color.tealBright};outline-offset:2px;}`} />
      <span aria-hidden css={css`flex-shrink:0;width:42px;height:24px;border-radius:99px;background:${checked ? color.teal : color.mistDeep};position:relative;transition:background .15s;margin-top:2px;
        &::after{content:"";position:absolute;top:3px;${checked ? "left:3px" : "left:21px"};width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s;}`} />
      <span><span css={css`font-weight:600;`}>{label}</span>{hint && <span css={css`display:block;font-size:.8rem;color:${color.muted};`}>{hint}</span>}</span>
    </label>
  );
}
export const STATUS_LABEL: Record<string, string> = {
  draft: "مسودة", pending: "بانتظار المراجعة", scheduled: "مجدول", published: "منشور", rejected: "مرفوض", archived: "مؤرشف",
};
export function StatusPill({ s }: { s: string }) {
  const tone: Record<string, [string, string]> = {
    published: [color.mist, color.tealDeep], pending: [color.dateWash, color.date], scheduled: ["#E6ECF5", "#33558A"],
    rejected: [color.dangerWash, color.danger], draft: ["#EEF1F0", color.muted], archived: ["#EEF1F0", color.muted],
    approved: [color.mist, color.tealDeep], open: [color.dateWash, color.date], resolved: [color.mist, color.tealDeep],
  };
  const [bg, fg] = tone[s] ?? ["#EEF1F0", color.muted];
  return <span css={css`display:inline-block;padding:2px 10px;border-radius:99px;font-size:.75rem;font-weight:700;background:${bg};color:${fg};white-space:nowrap;`}>{STATUS_LABEL[s] ?? s}</span>;
}
