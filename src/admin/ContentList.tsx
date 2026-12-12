import { css } from "@emotion/react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, startAfter, where, type DocumentSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { auditedBatch, deleteCompetition, errorMessage } from "../lib/api";
import { Img } from "../components/MediaView";
import { TYPE_LABEL } from "../lib/roles";
import { fmtHijriShort, fmtRelative, fmtTime } from "../lib/format";
import { Button, Chip, EmptyState, ErrorState, Skeleton, useToast } from "../components/ui";
import { postLink } from "../components/PostCard";
import { AdminTitle, panel, StatusPill } from "./kit";
import { color } from "../theme/tokens";
import type { Post, PostStatus } from "../lib/types";

const TABS: { s: PostStatus | "mine"; label: string }[] = [
  { s: "pending", label: "بانتظار المراجعة" }, { s: "published", label: "منشور" }, { s: "scheduled", label: "مجدول" },
  { s: "draft", label: "مسودات" }, { s: "rejected", label: "مرفوض" }, { s: "archived", label: "مؤرشف" }, { s: "mine", label: "منشوراتي" },
];

export default function ContentList() {
  const { user, can } = useAuth();
  const toast = useToast();
  const reviewer = can("post.publish") || can("post.manage_all");
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get("s") as PostStatus | "mine") ?? (reviewer ? "pending" : "mine");
  const [items, setItems] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [done, setDone] = useState(false);

  const load = useCallback(async (reset: boolean) => {
    setLoading(true); setErr(null);
    try {
      const base = tab === "mine" || !reviewer
        ? [where("authorId", "==", user!.uid), orderBy("createdAt", "desc")]
        : [where("status", "==", tab), orderBy("createdAt", "desc")];
      const q = query(collection(db, "posts"), ...base, ...(reset || !cursor ? [] : [startAfter(cursor)]), limit(25));
      const s = await getDocs(q);
      const page = s.docs.map((d) => ({ id: d.id, ...d.data() }) as Post);
      setItems((p) => (reset ? page : [...p, ...page]));
      setCursor(s.docs[s.docs.length - 1] ?? null);
      setDone(s.docs.length < 25);
    } catch (e) { setErr(errorMessage(e)); }
    finally { setLoading(false); }
  }, [tab, reviewer, user, cursor]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setCursor(null); void load(true); }, [tab]);

  async function setStatus(p: Post, status: PostStatus) {
    try {
      // كل قرار مراجعة يُسجَّل في سجل التدقيق باسم المراجع (القواعد ترفضه بدون ذلك)
      const { b, auditRef } = auditedBatch(user!.uid, `post.${status}`, `posts/${p.id}`, { from: p.status });
      b.update(doc(db, "posts", p.id), { status, reviewedBy: user!.uid, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef, ...(status === "published" && p.status === "pending" ? { publishAt: serverTimestamp() } : {}) });
      await b.commit();
      setItems((xs) => xs.filter((x) => x.id !== p.id || tab === "mine").map((x) => (x.id === p.id ? { ...x, status } : x)));
      toast(status === "published" ? "تم النشر." : status === "rejected" ? "رُفض المنشور." : "تم التحديث.");
    } catch (e) { toast(errorMessage(e), "error"); }
  }
  async function remove(p: Post) {
    if (!confirm(`حذف "${p.title || "المنشور"}" نهائياً؟`)) return;
    try { await (p.type === "competition" ? deleteCompetition(p) : deleteDoc(doc(db, "posts", p.id))); setItems((xs) => xs.filter((x) => x.id !== p.id)); toast("حُذف المنشور."); }
    catch (e) { toast(errorMessage(e), "error"); }
  }

  const tabs = reviewer ? TABS : TABS.filter((t) => t.s === "mine");
  return (
    <div css={css`max-width:960px;`}>
      <AdminTitle title="المحتوى" action={<Link to="/admin/new"><Button>منشور جديد</Button></Link>} />
      <div css={css`display:flex;gap:8px;overflow-x:auto;margin-bottom:16px;padding-bottom:4px;`}>
        {tabs.map((t) => <Chip key={t.s} active={tab === t.s} onClick={() => setSp({ s: t.s }, { replace: true })}>{t.label}</Chip>)}
      </div>
      {err && <ErrorState message={err} onRetry={() => load(true)} />}
      <div css={css`display:grid;gap:10px;`}>
        {items.map((p) => {
          const mine = p.authorId === user!.uid;
          const editable = p.type === "competition" ? can("competition.manage") : can("post.manage_all") || mine;
          return (
            <article key={p.id} css={[panel, css`display:grid;gap:10px;padding:14px 16px;`]}>
              <div css={css`display:flex;gap:10px;align-items:flex-start;`}>
                {p.media?.[0] && <div css={css`width:56px;border-radius:10px;overflow:hidden;flex-shrink:0;`}><Img m={p.media[0]} ratio="1/1" /></div>}
                <div css={css`flex:1;min-width:0;display:grid;gap:3px;`}>
                  <p css={css`font-weight:700;`}>{p.title || p.body.slice(0, 60) || "بدون عنوان"}</p>
                  <p css={css`font-size:.8rem;color:${color.muted};`}>
                    {TYPE_LABEL[p.type]} · {p.authorName} · {fmtRelative(p.createdAt)}
                    {p.status === "scheduled" && ` · يُنشر ${fmtHijriShort(p.publishAt)} ${fmtTime(p.publishAt)}`}
                    {p.status === "published" && ` · ${p.counts.views} مشاهدة · ${p.counts.likes} إعجاب · ${p.counts.comments} تعليق`}
                    {p.visibility === "members" && " · للأعضاء"}
                  </p>
                </div>
                <StatusPill s={p.status} />
              </div>
              <div css={css`display:flex;gap:6px;flex-wrap:wrap;`}>
                {can("post.publish") && p.status === "pending" && <><Button size="sm" onClick={() => setStatus(p, "published")}>اعتماد ونشر</Button><Button size="sm" variant="danger" onClick={() => setStatus(p, "rejected")}>رفض</Button></>}
                {p.status === "published" && <Link to={postLink(p)}><Button size="sm" variant="secondary">عرض</Button></Link>}
                {editable && <Link to={p.type === "competition" ? `/admin/competitions/${p.id}` : `/admin/edit/${p.id}`}><Button size="sm" variant="secondary">تعديل</Button></Link>}
                {can("post.publish") && p.status === "published" && <Button size="sm" variant="ghost" onClick={() => setStatus(p, "archived")}>أرشفة</Button>}
                {can("post.publish") && p.status === "archived" && <Button size="sm" variant="ghost" onClick={() => setStatus(p, "published")}>إعادة النشر</Button>}
                {(can("post.manage_all") || (p.type === "competition" && can("competition.manage")) || (mine && ["draft", "pending", "rejected"].includes(p.status))) && <Button size="sm" variant="ghost" onClick={() => remove(p)}>حذف</Button>}
              </div>
            </article>
          );
        })}
        {loading && <Skeleton h={90} />}
        {!loading && !items.length && !err && <EmptyState title="لا يوجد محتوى هنا" />}
        {!done && !loading && items.length > 0 && <Button variant="secondary" onClick={() => load(false)}>المزيد</Button>}
      </div>
    </div>
  );
}
