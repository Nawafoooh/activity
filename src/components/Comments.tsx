import { css } from "@emotion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import * as Mo from "motion/react-m";
import { Clock, Lock, MessageCircle } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useComments } from "../lib/data";
import { errorMessage, submitComment } from "../lib/api";
import { fmtRelative } from "../lib/format";
import { Avatar } from "./Avatar";
import { ReportButton } from "./Actions";
import { Button, EmptyState, ErrorState, Skeleton, useToast } from "./ui";
import { color, radius } from "../theme/tokens";
import type { Comment, Post } from "../lib/types";

export function Comments({ post, prompt = "شاركنا رأيك…" }: { post: Post; prompt?: string }) {
  const { isMember, user, loading: authLoading } = useAuth();
  const { items, loading, done, error, loadMore } = useComments(post.id, isMember);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);

  if (authLoading) return null;
  if (!isMember) {
    return (
      <div css={css`display:flex;gap:12px;align-items:center;padding:16px;border-radius:${radius.md};background:${color.mist};`}>
        <Lock size={20} color={color.teal} aria-hidden />
        <p css={css`flex:1;font-size:.92rem;`}>التعليقات متاحة لطلاب ومنسوبي المدرسة فقط حفاظاً على خصوصيتهم.</p>
        <Link to={`/login?next=/p/${post.id}`} css={css`font-weight:700;color:${color.teal};white-space:nowrap;`}>سجّل دخولك</Link>
      </div>
    );
  }

  const roots = items.filter((c) => !c.parentId);
  const replies = (id: string) => items.filter((c) => c.parentId === id);

  return (
    <section aria-label="التعليقات" css={css`display:grid;gap:16px;`}>
      {post.allowComments !== false ? (
        <Composer post={post} placeholder={prompt} replyTo={replyTo} onDone={() => setReplyTo(null)} onCancelReply={() => setReplyTo(null)} />
      ) : (
        <p css={css`color:${color.muted};font-size:.9rem;`}>التعليقات مغلقة على هذا المنشور.</p>
      )}
      {error && <ErrorState message={error} onRetry={loadMore} />}
      {loading && !items.length && [0, 1].map((i) => <div key={i} css={css`display:flex;gap:10px;`}><Skeleton h={34} w={34} r="50%" /><div css={css`flex:1;display:grid;gap:6px;`}><Skeleton h={12} w="30%" /><Skeleton h={12} /></div></div>)}
      {!loading && !roots.length && !error && <EmptyState icon={<MessageCircle size={24} />} title="ما فيه تعليقات للحين" body="كن أول من يشارك رأيه." />}
      <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:14px;`}>
        {roots.map((c) => (
          <li key={c.id}>
            <CommentRow c={c} mine={c.authorId === user?.uid} onReply={post.allowComments !== false && c.status === "approved" ? () => setReplyTo(c) : undefined} />
            {replies(c.id).length > 0 && (
              <ul css={css`list-style:none;margin:10px 0 0;padding:0 44px 0 0;display:grid;gap:10px;border-inline-start:2px solid ${color.mist};`}>
                {replies(c.id).map((r) => <li key={r.id} css={css`padding-inline-start:12px;`}><CommentRow c={r} mine={r.authorId === user?.uid} /></li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {!done && items.length > 0 && <Button variant="secondary" onClick={loadMore} loading={loading}>عرض المزيد من التعليقات</Button>}
    </section>
  );
}

function CommentRow({ c, mine, onReply }: { c: Comment; mine: boolean; onReply?: () => void }) {
  return (
    <Mo.article initial={{ opacity: 0 }} animate={{ opacity: 1 }} css={css`display:flex;gap:10px;`}>
      <Avatar avatar={c.authorAvatar ?? undefined} name={c.authorName} role={c.authorRole} size={34} />
      <div css={css`flex:1;min-width:0;`}>
        <div css={css`background:${c.status === "pending" ? color.dateWash : color.paper};border-radius:4px ${radius.md} ${radius.md} ${radius.md};padding:9px 13px;`}>
          <p css={css`font-size:.85rem;font-weight:700;display:flex;gap:6px;flex-wrap:wrap;align-items:baseline;`}>
            {c.authorName}
            <span css={css`font-weight:500;color:${color.muted};font-size:.75rem;`}>{c.authorRole === "student" ? c.authorClass ? `طالب ${c.authorClass}` : "طالب" : c.authorRoleLabel}</span>
          </p>
          <p dir="auto" css={css`white-space:pre-wrap;overflow-wrap:anywhere;font-size:.95rem;`}>{c.body}</p>
        </div>
        <div css={css`display:flex;gap:14px;align-items:center;padding:4px 6px 0;font-size:.78rem;color:${color.muted};`}>
          <span>{fmtRelative(c.createdAt)}</span>
          {c.status === "pending" && mine && <span css={css`display:inline-flex;gap:4px;align-items:center;color:${color.date};font-weight:600;`}><Clock size={13} /> بانتظار المراجعة — يظهر لك فقط</span>}
          {onReply && <button onClick={onReply} css={css`border:0;background:none;padding:0;color:${color.teal};font-weight:600;font-size:.8rem;`}>رد</button>}
          {!mine && c.status === "approved" && <ReportButton compact targetType="comment" targetId={c.id} postId={c.postId} excerpt={c.body} />}
        </div>
      </div>
    </Mo.article>
  );
}

function Composer({ post, placeholder, replyTo, onDone, onCancelReply }: { post: Post; placeholder: string; replyTo: Comment | null; onDone: () => void; onCancelReply: () => void }) {
  const { profile, role, can } = useAuth();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const max = 600;
  async function send() {
    if (!body.trim()) return;
    setBusy(true);
    try {
      const r = await submitComment({ postId: post.id, body, parentId: replyTo?.id }, can("comment.moderate"));
      setBody(""); onDone();
      toast(r.status === "pending" ? "وصل تعليقك، وبيظهر بعد مراجعة المشرف." : "تم نشر تعليقك.");
    } catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }
  return (
    <div css={css`display:flex;gap:10px;align-items:flex-start;`}>
      <Avatar avatar={profile?.avatar} name={profile?.displayName} role={role ?? undefined} size={36} />
      <div css={css`flex:1;display:grid;gap:8px;`}>
        {replyTo && (
          <p css={css`font-size:.8rem;color:${color.muted};`}>رد على {replyTo.authorName} · <button onClick={onCancelReply} css={css`border:0;background:none;padding:0;color:${color.teal};font-size:.8rem;`}>إلغاء</button></p>
        )}
        <label htmlFor={`c-${post.id}`} className="sr-only">اكتب تعليقك</label>
        <textarea id={`c-${post.id}`} value={body} onChange={(e) => setBody(e.target.value.slice(0, max))} placeholder={replyTo ? "اكتب ردك…" : placeholder} rows={2}
          css={css`width:100%;padding:11px 14px;border:1px solid ${color.line};border-radius:${radius.md};resize:vertical;min-height:48px;font-size:.95rem;&:focus{outline:none;border-color:${color.teal};box-shadow:0 0 0 3px ${color.mist};}`} />
        {body && (
          <div css={css`display:flex;justify-content:space-between;align-items:center;`}>
            <span css={css`font-size:.75rem;color:${color.muted};`}>{body.length}/{max} · بدون روابط أو أرقام تواصل</span>
            <Button size="sm" onClick={send} loading={busy}>إرسال</Button>
          </div>
        )}
      </div>
    </div>
  );
}
