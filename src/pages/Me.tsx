import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { Bell, LogOut, Medal } from "lucide-react";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { useSeo } from "../lib/seo";
import { classLabel, ROLE_LABEL } from "../lib/roles";
import { fmtHijri, fmtRelative } from "../lib/format";
import { errorMessage } from "../lib/api";
import { useNotifications } from "../lib/notifications";
import { Page } from "../components/Shell";
import { Avatar, AVATARS } from "../components/Avatar";
import { Button, EmptyState, Skeleton, useToast } from "../components/ui";
import { color, radius } from "../theme/tokens";
import type { Achievement, Comment } from "../lib/types";

export function Me() {
  useSeo({ title: "ملفي", noindex: true });
  const { user, profile, role, loading, logout, isMember } = useAuth();
  const toast = useToast();
  const [sp] = useSearchParams();
  const welcome = sp.get("welcome");
  const [achs, setAchs] = useState<Achievement[] | null>(null);
  const [mine, setMine] = useState<Comment[] | null>(null);

  useEffect(() => {
    if (!user || !isMember) return;
    // الأوسمة مرتبطة بسجل الطالب، فتبقى له حتى لو أعيد إصدار حسابه
    const who = profile?.studentId ? where("studentId", "==", profile.studentId) : where("studentUid", "==", user.uid);
    getDocs(query(collection(db, "achievements"), who, orderBy("createdAt", "desc"), limit(20)))
      .then((s) => setAchs(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Achievement))).catch(() => setAchs([]));
    getDocs(query(collection(db, "comments"), where("authorId", "==", user.uid), orderBy("createdAt", "desc"), limit(10)))
      .then((s) => setMine(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Comment))).catch(() => setMine([]));
  }, [user, isMember, profile?.studentId]);

  if (loading) return <Page><Skeleton h={160} r={radius.lg} /></Page>;
  if (!user) return <Navigate to="/login?next=/me" replace />;
  if (!role) return <Navigate to="/register" replace />;

  async function pick(a: string) {
    try { await updateDoc(doc(db, "users", user!.uid), { avatar: a, updatedAt: serverTimestamp() }); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  const statusLabel: Record<string, string> = { pending: "بانتظار المراجعة", approved: "منشور", rejected: "لم يُعتمد", removed: "محذوف" };

  return (
    <Page>
      {welcome && <p role="status" css={css`padding:14px 16px;border-radius:${radius.md};background:${color.mist};font-weight:600;margin-bottom:16px;`}>هلا والله يا {welcome}! تفعّل حسابك، اختر صورتك الرمزية وابدأ المشاركة.</p>}
      <section css={css`display:flex;gap:16px;align-items:center;margin-bottom:24px;`}>
        <Avatar avatar={profile?.avatar} name={profile?.displayName} size={72} />
        <div css={css`flex:1;min-width:0;`}>
          <h1 css={css`font-size:1.4rem;`}>{profile?.displayName}</h1>
          <p css={css`color:${color.muted};`}>{role === "student" ? classLabel(profile?.grade, profile?.section) : profile?.title || ROLE_LABEL[role]}</p>
        </div>
      </section>

      <section css={box}>
        <h2 css={h2}>صورتك الرمزية</h2>
        <p css={css`font-size:.85rem;color:${color.muted};margin-bottom:12px;`}>حفاظاً على خصوصيتك، نستخدم صوراً رمزية بدل الصور الشخصية.</p>
        <div role="radiogroup" aria-label="الصورة الرمزية" css={css`display:flex;flex-wrap:wrap;gap:10px;`}>
          {Object.entries(AVATARS).map(([k, a]) => (
            <button key={k} role="radio" aria-checked={profile?.avatar === k} aria-label={a.label} onClick={() => pick(k)}
              css={css`border:2px solid ${profile?.avatar === k ? color.teal : "transparent"};border-radius:50%;padding:2px;background:none;`}>
              <Avatar avatar={k} size={46} />
            </button>
          ))}
        </div>
      </section>

      <section css={box}>
        <h2 css={h2}>إنجازاتي وشاراتي</h2>
        {achs === null ? <Skeleton h={40} /> : achs.length === 0 ? <p css={css`color:${color.muted};`}>ما فيه إنجازات مسجلة للحين. شارك في المسابقات والأنشطة!</p> : (
          <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:8px;`}>
            {achs.map((a) => <li key={a.id} css={css`display:flex;gap:10px;align-items:center;`}><Medal size={18} color={color.date} /> <span css={css`font-weight:600;`}>{a.title}</span> <span css={css`color:${color.muted};font-size:.8rem;`}>{fmtHijri(a.createdAt)}</span></li>)}
          </ul>
        )}
      </section>

      <section css={box}>
        <h2 css={h2}>مشاركاتي الأخيرة</h2>
        {mine === null ? <Skeleton h={40} /> : mine.length === 0 ? <p css={css`color:${color.muted};`}>ما شاركت بتعليق للحين.</p> : (
          <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:10px;`}>
            {mine.map((c) => (
              <li key={c.id}><Link to={`/p/${c.postId}`} css={css`display:grid;gap:2px;`}>
                <span css={css`display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;`}>{c.body}</span>
                <span css={css`font-size:.78rem;color:${c.status === "approved" ? color.muted : color.date};`}>{statusLabel[c.status]} · {fmtRelative(c.createdAt)}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </section>

      <div css={css`display:flex;gap:10px;flex-wrap:wrap;`}>
        <Link to="/me/notifications" css={css`display:inline-flex;gap:8px;align-items:center;padding:10px 18px;border-radius:${radius.pill};background:${color.mist};color:${color.tealDeep};font-weight:600;`}><Bell size={17} /> الإشعارات</Link>
        <Button variant="secondary" onClick={() => logout()}><LogOut size={17} /> تسجيل الخروج</Button>
      </div>
    </Page>
  );
}

export function Notifications() {
  useSeo({ title: "الإشعارات", noindex: true });
  const { user } = useAuth();
  const { items, loading } = useNotifications();
  useEffect(() => {
    if (!user) return;
    const unread = items.filter((n) => !n.read);
    if (!unread.length) return;
    const b = writeBatch(db);
    unread.forEach((n) => b.update(doc(db, `users/${user.uid}/notifications/${n.id}`), { read: true }));
    b.commit().catch(() => {});
  }, [items, user]);
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Page>
      <h1 css={css`font-size:1.6rem;margin-bottom:16px;`}>الإشعارات</h1>
      {loading ? <Skeleton h={60} /> : items.length === 0 ? <EmptyState icon={<Bell size={24} />} title="ما عندك إشعارات" body="بنعلمك هنا لما يُنشر تعليقك أو تفوز في مسابقة." /> : (
        <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:8px;`}>
          {items.map((n) => (
            <li key={n.id}>
              <Link to={n.link ?? "#"} css={css`display:grid;gap:2px;padding:14px;border-radius:${radius.md};background:${n.read ? "#fff" : color.mist};border:1px solid ${color.line};`}>
                <span css={css`font-weight:700;`}>{n.title}</span>
                {n.body && <span css={css`font-size:.9rem;color:${color.inkSoft};`}>{n.body}</span>}
                <span css={css`font-size:.78rem;color:${color.muted};`}>{fmtRelative(n.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
const box = css`background:#fff;border:1px solid ${color.line};border-radius:${radius.lg};padding:18px;margin-bottom:14px;`;
const h2 = css`font-size:1.05rem;margin-bottom:10px;`;
