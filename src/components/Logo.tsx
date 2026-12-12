import { css } from "@emotion/react";
import { color } from "../theme/tokens";

/** أيقونة المنصة: نافذة "روشان" مدنية — قوس تحته شبكة خشبية، رمزاً للنافذة التي يطل منها المجتمع المدرسي. */
export function Mark({ size = 36, tone = "teal" }: { size?: number; tone?: "teal" | "white" }) {
  const bg = tone === "teal" ? color.teal : color.white;
  const fg = tone === "teal" ? color.white : color.teal;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill={bg} />
      <path d="M11.5 31V18.5a8.5 8.5 0 0 1 17 0V31Z" fill={fg} />
      <g stroke={bg} strokeWidth="1.7" strokeLinecap="round">
        <path d="M14.5 21.5h11M14.5 25h11M14.5 28.5h11" />
        <path d="M20 13.5V31" />
      </g>
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span css={css`display: inline-flex; align-items: center; gap: 10px;`}>
      <Mark size={compact ? 32 : 38} />
      <span css={css`display: flex; flex-direction: column; line-height: 1.15;`}>
        <span css={css`font-weight: 700; font-size: ${compact ? "1.05rem" : "1.2rem"}; color: ${color.ink};`}>المنذر</span>
        <span css={css`font-size: 0.72rem; color: ${color.muted}; font-weight: 500;`}>المجتمع الرقمي</span>
      </span>
    </span>
  );
}

/** نمط الروشان: شبكة معينات خفيفة تُستخدم كملمس في مساحة الترحيب فقط. */
export function LatticeBg({ opacity = 0.09, tone = color.teal }: { opacity?: number; tone?: string }) {
  return (
    <svg aria-hidden="true" css={css`position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;`}>
      <defs>
        <pattern id={`rawashin-${tone.replace("#", "")}`} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="28" height="28" fill="none" />
          <path d="M0 14h28M14 0v28" stroke={tone} strokeWidth="1.2" />
          <rect x="11" y="11" width="6" height="6" fill={tone} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#rawashin-${tone.replace("#", "")})`} opacity={opacity} />
    </svg>
  );
}
