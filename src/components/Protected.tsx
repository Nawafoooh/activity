import { css } from "@emotion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useGeneralSettings } from "../lib/settings";
import { color, radius } from "../theme/tokens";

/**
 * وسائل ردع لحماية المحتوى الحساس. تنبيه هندسي:
 * المتصفح لا يستطيع منع لقطة الشاشة أو التصوير بكاميرا أخرى على أي نظام. هذه الوسائل
 * تقلل النسخ العابر وتجعل أي لقطة قابلة للتتبع (علامة مائية باسم المستخدم)، ولا تضمن المنع.
 */
export function Protected({ children, enabled = true, label = "محتوى محمي" }: { children: ReactNode; enabled?: boolean; label?: string }) {
  const { user, profile } = useAuth();
  const settings = useGeneralSettings();
  const active = enabled && settings.protectSensitive;
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active || !settings.blurOnHidden) return;
    const hide = () => setHidden(true);
    const show = () => setHidden(false);
    const vis = () => (document.hidden ? hide() : show());
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("blur", hide); window.removeEventListener("focus", show); window.removeEventListener("pagehide", hide);
    };
  }, [active, settings.blurOnHidden]);

  // العلامة المائية: الاسم + معرف قصير غير حساس + تاريخ ووقت العرض
  const mark = useMemo(() => {
    if (!active) return "";
    const who = profile?.displayName?.split(" ").slice(0, 2).join(" ") ?? "زائر";
    const id = user ? user.uid.slice(-6).toUpperCase() : "PUBLIC";
    const when = new Intl.DateTimeFormat("ar-SA-u-nu-latn", { dateStyle: "short", timeStyle: "short" }).format(new Date());
    const text = `${who} · ${id} · ${when}`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='170'><text x='150' y='90' fill='rgba(18,48,47,0.13)' font-family='IBM Plex Sans Arabic, sans-serif' font-size='13' text-anchor='middle' transform='rotate(-24 150 90)' direction='rtl'>${text.replace(/[<>&'"]/g, "")}</text></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }, [active, profile?.displayName, user]);

  if (!active) return <>{children}</>;
  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      css={css`
        position: relative; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
        & img, & video { pointer-events: auto; -webkit-user-drag: none; }
        @media print { display: none; }
      `}
    >
      <div css={css`transition: filter .2s; filter: ${hidden ? "blur(22px)" : "none"};`}>{children}</div>
      <div aria-hidden css={css`position:absolute;inset:0;pointer-events:none;background-image:${mark};background-repeat:repeat;border-radius:inherit;`} />
      {hidden && (
        <div css={css`position:absolute;inset:0;display:grid;place-items:center;`}>
          <span css={css`display:inline-flex;gap:8px;align-items:center;background:${color.ink};color:#fff;padding:8px 14px;border-radius:${radius.pill};font-size:.85rem;font-weight:600;`}>
            <EyeOff size={16} aria-hidden /> {label} — ارجع للصفحة لعرضه
          </span>
        </div>
      )}
    </div>
  );
}
