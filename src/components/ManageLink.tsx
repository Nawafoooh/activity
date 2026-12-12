import { css } from "@emotion/react";
import { Link } from "react-router-dom";
import { Settings2 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { color } from "../theme/tokens";
import type { Post } from "../lib/types";

/** رابط "إدارة" للطاقم فقط، ويظهر لمن تسمح له القواعد بالتعديل. القواعد تبقى هي الحماية. */
export function ManageLink({ post }: { post: Post }) {
  const { user, can } = useAuth();
  if (!user) return null;
  const competition = post.type === "competition";
  const allowed = competition ? can("competition.manage") : can("post.manage_all") || (post.authorId === user.uid && can("post.create"));
  if (!allowed) return null;
  const to = competition ? `/admin/competitions/${post.id}` : `/admin/edit/${post.id}`;
  return (
    <Link to={to} css={css`
      display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:999px;
      border:1px dashed ${color.mistDeep};color:${color.tealDeep};font-weight:700;font-size:.82rem;
      &:hover{background:${color.mist};}
    `}>
      <Settings2 size={15} aria-hidden /> {competition ? "إدارة المسابقة" : "تعديل"}
    </Link>
  );
}
