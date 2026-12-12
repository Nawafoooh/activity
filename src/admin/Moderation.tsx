import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where, Timestamp } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { auditedBatch, errorMessage, moderateComment } from "../lib/api";
import { fmtRelative } from "../lib/format";
import { Button, Chip, EmptyState, ErrorState, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel } from "./kit";
import { color } from "../theme/tokens";
import type { Comment } from "../lib/types";

interface Report { id: string; targetType: "post" | "comment"; targetId: string; postId: string; excerpt: string; reason: string; note: string; status: string; createdAt: Timestamp }
const REASON: Record<string, string> = { inappropriate: "غير لائق", bullying: "تنمر أو إساءة", privacy: "معلومات خاصة", spam: "إزعاج", other: "آخر" };

export default function Moderation() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("tab") === "reports" ? "reports" : "comments";
  return (
    <div css={css`max-width:860px;`}>
      <AdminTitle title="المراجعة" sub="التعليقات لا تظهر للطلاب قبل اعتمادها." />
      <div css={css`display:flex;gap:8px;margin-bottom:16px;`}>
        <Chip active={tab === "comments"} onClick={() => setSp({}, { replace: true })}>تعليقات بانتظار المراجعة</Chip>
        <Chip active={tab === "reports"} onClick={() => setSp({ tab: "reports" }, { replace: true })}>البلاغات</Chip>
      </div>
      {tab === "comments" ? <CommentQueue /> : <Reports />}
    </div>
  );
}

function CommentQueue() {
  const toast = useToast();
  const [items, setItems] = useState<Comment[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => getDocs(query(collection(db, "comments"), where("status", "==", "pending"), orderBy("createdAt", "asc"), limit(50)))
    .then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Comment))).catch((e) => setErr(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  async function decide(c: Comment, decision: "approve" | "reject") {
    setBusy(c.id);
    try { await moderateComment(c, decision); setItems((xs) => xs!.filter((x) => x.id !== c.id)); toast(decision === "approve" ? "اعتُمد التعليق." : "رُفض التعليق."); }
    catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(null); }
  }
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!items) return <Skeleton h={100} />;
  if (!items.length) return <EmptyState title="ما فيه تعليقات تنتظر" body="كل شيء تمت مراجعته." />;
  return (
    <div css={css`display:grid;gap:10px;`}>
      {items.map((c) => (
        <article key={c.id} css={[panel, css`display:grid;gap:10px;padding:14px 16px;`]}>
          <p css={css`font-size:.8rem;color:${color.muted};`}>{c.authorName} · {c.authorClass ? `فصل ${c.authorClass}` : c.authorRoleLabel} · {fmtRelative(c.createdAt)} · <Link to={`/p/${c.postId}`} css={css`color:${color.teal};`}>المنشور</Link>{c.parentId && " · رد"}</p>
          <p css={css`white-space:pre-wrap;overflow-wrap:anywhere;font-size:1rem;`}>{c.body}</p>
          <div css={css`display:flex;gap:8px;`}>
            <Button size="sm" onClick={() => decide(c, "approve")} loading={busy === c.id}>اعتماد</Button>
            <Button size="sm" variant="danger" onClick={() => decide(c, "reject")} disabled={busy === c.id}>رفض</Button>
          </div>
        </article>
      ))}
    </div>
  );
}

function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<Report[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => getDocs(query(collection(db, "reports"), where("status", "==", "open"), orderBy("createdAt", "desc"), limit(50)))
    .then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Report))).catch((e) => setErr(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  async function resolve(r: Report, resolution: "removed" | "dismissed") {
    try {
      if (resolution === "removed") {
        if (r.targetType === "comment") {
          const cs = await getDoc(doc(db, "comments", r.targetId));
          if (cs.exists()) await moderateComment({ id: cs.id, ...(cs.data() as Omit<Comment, "id">) }, "remove");
        } else {
          const { b, auditRef } = auditedBatch(user!.uid, "post.archive", `posts/${r.targetId}`, { report: r.id });
          b.update(doc(db, "posts", r.targetId), { status: "archived", reviewedBy: user!.uid, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(), auditRef });
          await b.commit();
        }
      }
      await updateDoc(doc(db, "reports", r.id), { status: "resolved", resolution, resolvedBy: user!.uid, resolvedAt: serverTimestamp() });
      setItems((xs) => xs!.filter((x) => x.id !== r.id));
      toast(resolution === "removed" ? "أُزيل المحتوى وأُغلق البلاغ." : "أُغلق البلاغ.");
    } catch (e) { toast(errorMessage(e), "error"); }
  }
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!items) return <Skeleton h={100} />;
  if (!items.length) return <EmptyState title="لا توجد بلاغات مفتوحة" />;
  return (
    <div css={css`display:grid;gap:10px;`}>
      {items.map((r) => (
        <article key={r.id} css={[panel, css`display:grid;gap:8px;padding:14px 16px;`]}>
          <p css={css`font-size:.8rem;color:${color.muted};`}>{r.targetType === "post" ? "منشور" : "تعليق"} · السبب: <b css={css`color:${color.danger};`}>{REASON[r.reason]}</b> · {fmtRelative(r.createdAt)} · <Link to={`/p/${r.postId}`} css={css`color:${color.teal};`}>فتح</Link></p>
          <p css={css`padding:10px;background:${color.paper};border-radius:10px;`}>{r.excerpt}</p>
          {r.note && <p css={css`font-size:.88rem;`}>ملاحظة المبلّغ: {r.note}</p>}
          <div css={css`display:flex;gap:8px;`}>
            <Button size="sm" variant="danger" onClick={() => resolve(r, "removed")}>{r.targetType === "post" ? "أرشفة المنشور" : "حذف التعليق"}</Button>
            <Button size="sm" variant="secondary" onClick={() => resolve(r, "dismissed")}>لا مخالفة</Button>
          </div>
        </article>
      ))}
    </div>
  );
}
