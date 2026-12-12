import { css } from "@emotion/react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Sheet } from "./ui";
import { Mark } from "./Logo";
import { color, radius } from "../theme/tokens";

const Ctx = createContext<(reason?: string) => void>(() => {});
export const useLoginPrompt = () => useContext(Ctx);

export function LoginPromptProvider({ children }: { children: ReactNode }) {
  const [reason, setReason] = useState<string | null>(null);
  const loc = useLocation();
  const open = useCallback((r?: string) => setReason(r ?? "سجّل دخولك عشان تتفاعل مع زملاءك."), []);
  const next = encodeURIComponent(loc.pathname + loc.search);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Sheet open={reason !== null} onClose={() => setReason(null)} title="انضم للمجتمع">
        <div css={css`display:grid;justify-items:center;text-align:center;gap:12px;padding:8px 0 4px;`}>
          <Mark size={52} />
          <p css={css`font-size:1.05rem;font-weight:600;`}>{reason}</p>
          <p css={css`color:${color.muted};font-size:.92rem;max-width:36ch;`}>التصفح متاح للجميع، أما الإعجاب والتعليق والمشاركة في المسابقات فهي لطلاب ومنسوبي المدرسة.</p>
          <div css={css`display:grid;gap:10px;width:100%;margin-top:8px;`}>
            <Link to={`/login?next=${next}`} onClick={() => setReason(null)} css={btn(true)}>تسجيل الدخول</Link>
            <Link to={`/register?next=${next}`} onClick={() => setReason(null)} css={btn(false)}>تفعيل حساب طالب جديد</Link>
          </div>
        </div>
      </Sheet>
    </Ctx.Provider>
  );
}
const btn = (primary: boolean) => css`
  display:flex;justify-content:center;align-items:center;min-height:48px;border-radius:${radius.pill};font-weight:600;
  background:${primary ? color.teal : color.mist};color:${primary ? "#fff" : color.tealDeep};
`;
