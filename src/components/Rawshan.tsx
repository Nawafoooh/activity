import { css } from "@emotion/react";
import { useId } from "react";
import * as Mo from "motion/react-m";
import { color, ease } from "../theme/tokens";

/** ضوء ما خلف النافذة حسب ساعة اليوم: شمس الصباح، نهار، ثم هلال المساء. */
export type DayLight = "morning" | "day" | "evening";
export function dayLight(d = new Date()): DayLight {
  const h = d.getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "day";
  return "evening";
}

const SKY: Record<DayLight, string> = { morning: "#F7E6C4", day: "#DDEFEA", evening: "#0E3F3B" };

// النافذة 120×168: قوس علوي بشبكة معينات، ولوح سفلي بقوائم خشبية عمودية — كما في رواشين المدينة القديمة.
const W = 120, H = 168, ARCH = "M14 168V62a46 46 0 0 1 92 0v106Z";
const PANEL_Y = 124;

function latticeLines() {
  const lines: string[] = [];
  for (let k = -H; k < W + H; k += 17) {
    lines.push(`M${k} 0L${k + PANEL_Y} ${PANEL_Y}`);
    lines.push(`M${k} 0L${k - PANEL_Y} ${PANEL_Y}`);
  }
  return lines;
}
const LINES = latticeLines();

/**
 * روشان مدني مرسوم يدوياً: هو لحظة الهوية في الترحيب.
 * الشبكة تُرسم مرة واحدة عند الفتح (وتظهر مباشرة مع "تقليل الحركة").
 */
export function Rawshan({ light = dayLight(), animate = true }: { light?: DayLight; animate?: boolean }) {
  const id = useId().replace(/:/g, "");
  const wood = color.dateBright;
  const slat = light === "evening" ? "rgba(246,238,223,.5)" : color.dateBright;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" css={css`display:block;width:100%;height:auto;overflow:visible;`}>
      <defs>
        <clipPath id={`in-${id}`}><path d={ARCH} /></clipPath>
        <clipPath id={`top-${id}`}><rect x="0" y="0" width={W} height={PANEL_Y} /></clipPath>
      </defs>
      <g clipPath={`url(#in-${id})`}>
        <rect width={W} height={H} fill={SKY[light]} />
        {light === "morning" && <circle cx="38" cy="96" r="17" fill={wood} opacity=".9" />}
        {light === "day" && <circle cx="78" cy="48" r="14" fill="#FFF7E2" />}
        {light === "evening" && (
          <g fill="#F6EEDF">
            <path d="M84 40a15 15 0 1 0 12 24a12 12 0 1 1-12-24Z" />
            <circle cx="40" cy="58" r="1.4" /><circle cx="58" cy="34" r="1.1" /><circle cx="30" cy="92" r="1.1" />
          </g>
        )}
        <g clipPath={`url(#top-${id})`} stroke={slat} strokeWidth="1.7" strokeLinecap="round" fill="none">
          {LINES.map((d, i) => (
            <Mo.path key={d} d={d}
              initial={animate ? { pathLength: 0, opacity: 0 } : false}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.9, ease, delay: 0.15 + (i % 12) * 0.04 }} />
          ))}
        </g>
        {/* اللوح السفلي: قوائم خشبية */}
        <rect x="0" y={PANEL_Y} width={W} height={H - PANEL_Y} fill={light === "evening" ? "#0A302D" : color.dateWash} />
        <g stroke={wood} strokeWidth="3">
          {[30, 46, 60, 74, 90].map((x) => <path key={x} d={`M${x} ${PANEL_Y + 6}V${H}`} />)}
        </g>
      </g>
      {/* الإطار الخشبي والعارضة */}
      <path d={ARCH} fill="none" stroke={wood} strokeWidth="7" strokeLinejoin="round" />
      <path d={`M14 ${PANEL_Y}h92`} stroke={wood} strokeWidth="5" />
      <path d="M6 168h108" stroke={wood} strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
