import { css } from "@emotion/react";
import { BookOpen, Atom, Palette, Trophy, Globe2, PenLine, Rocket, Leaf, ShieldCheck, Landmark, type LucideIcon } from "lucide-react";
import { color } from "../theme/tokens";
import type { Role } from "../lib/types";

// صور رمزية جاهزة بدلاً من الصور الشخصية — لحماية خصوصية الطلاب
export const AVATARS: Record<string, { icon: LucideIcon; bg: string; fg: string; label: string }> = {
  a1: { icon: BookOpen, bg: "#E3F0EE", fg: "#0F7A72", label: "كتاب" },
  a2: { icon: Atom, bg: "#E6ECF5", fg: "#33558A", label: "علوم" },
  a3: { icon: Palette, bg: "#F5E9E4", fg: "#A04A2F", label: "فنون" },
  a4: { icon: Trophy, bg: "#F6EEDF", fg: "#A9782A", label: "كأس" },
  a5: { icon: Globe2, bg: "#E4F1F5", fg: "#1D6F86", label: "عالم" },
  a6: { icon: PenLine, bg: "#EEE9F3", fg: "#5B4A7A", label: "قلم" },
  a7: { icon: Rocket, bg: "#E9EEF0", fg: "#3D5755", label: "صاروخ" },
  a8: { icon: Leaf, bg: "#E7F2E6", fg: "#3F7A3A", label: "نخلة" },
};

export function Avatar({ avatar, name, role, size = 40 }: { avatar?: string; name?: string; role?: Role; size?: number }) {
  // الحسابات الرسمية (الإدارة) لها شارة مميزة
  if (role && ["principal", "sysadmin", "activity_lead"].includes(role) && !avatar) {
    const Icon = role === "activity_lead" ? ShieldCheck : Landmark;
    return <span aria-hidden css={wrap(size, color.teal, "#fff")}><Icon size={size * 0.48} /></span>;
  }
  const a = AVATARS[avatar ?? ""] ?? null;
  if (!a) {
    return <span aria-hidden css={wrap(size, color.mist, color.tealDeep)}><span css={css`font-weight:700;font-size:${size * 0.4}px;`}>{(name ?? "؟").trim().charAt(0)}</span></span>;
  }
  const Icon = a.icon;
  return <span aria-hidden css={wrap(size, a.bg, a.fg)}><Icon size={size * 0.5} strokeWidth={1.8} /></span>;
}
const wrap = (s: number, bg: string, fg: string) => css`
  display: inline-grid; place-items: center; width: ${s}px; height: ${s}px; border-radius: 50%; background: ${bg}; color: ${fg}; flex-shrink: 0;
`;
