import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { PenSquare, Camera, Trophy, MessagesSquare } from "lucide-react";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { AdminTitle, panel } from "./kit";
import { color, radius } from "../theme/tokens";

interface Stat { label: string; value: number | null; to?: string; attention?: boolean }

export default function Dashboard() {
  const { profile, can } = useAuth();
  const [stats, setStats] = useState<Stat[]>([]);

  useEffect(() => {
    const defs: { label: string; q: () => ReturnType<typeof query>; to?: string; attention?: boolean; cap: boolean }[] = [
      { label: "منشورات بانتظار المراجعة", q: () => query(collection(db, "posts"), where("status", "==", "pending")), to: "/admin/content?s=pending", attention: true, cap: can("post.publish") },
      { label: "تعليقات بانتظار المراجعة", q: () => query(collection(db, "comments"), where("status", "==", "pending")), to: "/admin/moderation", attention: true, cap: can("comment.moderate") },
      { label: "بلاغات مفتوحة", q: () => query(collection(db, "reports"), where("status", "==", "open")), to: "/admin/moderation?tab=reports", attention: true, cap: can("comment.moderate") },
      { label: "منشورات منشورة", q: () => query(collection(db, "posts"), where("status", "==", "published")), cap: can("post.publish") },
      { label: "طلاب مفعّلون", q: () => query(collection(db, "users"), where("role", "==", "student")), cap: true },
      { label: "طلاب في السجل", q: () => query(collection(db, "students")), to: "/admin/students", cap: can("users.manage") },
    ];
    const vis = defs.filter((d) => d.cap);
    setStats(vis.map((d) => ({ label: d.label, value: null, to: d.to, attention: d.attention })));
    vis.forEach((d, i) => getCountFromServer(d.q()).then((s) => setStats((prev) => prev.map((x, j) => (j === i ? { ...x, value: s.data().count } : x)))).catch(() => {}));
  }, [can]);

  const quick = [
    { to: "/admin/new?type=photo", label: "نشاط بالصور", icon: Camera, cap: can("post.create") },
    { to: "/admin/new?type=news", label: "خبر أو إعلان", icon: PenSquare, cap: can("post.create") },
    { to: "/admin/new?type=discussion", label: "سؤال للنقاش", icon: MessagesSquare, cap: can("post.create") },
    { to: "/admin/competitions/new", label: "مسابقة", icon: Trophy, cap: can("competition.manage") },
  ].filter((q) => q.cap);

  return (
    <div css={css`max-width:1000px;`}>
      <AdminTitle title={`أهلاً ${profile?.displayName?.split(" ")[0] ?? ""}`} sub="وش بتنشر اليوم؟" />
      {quick.length > 0 && (
        <div css={css`display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:24px;@media(min-width:720px){grid-template-columns:repeat(4,1fr);}`}>
          {quick.map((q, i) => (
            <Link key={q.to} to={q.to} css={css`display:grid;gap:10px;padding:18px;border-radius:${radius.lg};background:${i === 0 ? color.teal : "#fff"};color:${i === 0 ? "#fff" : color.ink};border:1px solid ${i === 0 ? color.teal : color.line};font-weight:700;`}>
              <q.icon size={24} aria-hidden /> {q.label}
            </Link>
          ))}
        </div>
      )}
      <div css={css`display:grid;grid-template-columns:repeat(2,1fr);gap:10px;@media(min-width:720px){grid-template-columns:repeat(3,1fr);}`}>
        {stats.map((s) => {
          const inner = (
            <>
              <span css={css`font-size:1.9rem;font-weight:700;color:${s.attention && s.value ? color.date : color.ink};`}>{s.value ?? "…"}</span>
              <span css={css`font-size:.85rem;color:${color.muted};`}>{s.label}</span>
            </>
          );
          return s.to ? <Link key={s.label} to={s.to} css={[panel, css`display:grid;gap:2px;&:hover{border-color:${color.mistDeep};}`]}>{inner}</Link> : <div key={s.label} css={[panel, css`display:grid;gap:2px;`]}>{inner}</div>;
        })}
      </div>
    </div>
  );
}
