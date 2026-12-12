import { css } from "@emotion/react";
import { useState } from "react";
import { AnimatePresence } from "motion/react";
import * as Mo from "motion/react-m";
import { Heart, MessageCircle, Eye, Share2, Flag } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useMyReaction } from "../lib/data";
import { api, errorMessage } from "../lib/api";
import { fmtNum } from "../lib/format";
import { useLoginPrompt } from "./LoginPrompt";
import { Button, Sheet, useToast } from "./ui";
import { color, radius } from "../theme/tokens";
import type { Post } from "../lib/types";

export function shareUrl(post: Pick<Post, "id">) {
  // رابط المشاركة يمر بدالة share لعرض معاينة الخبر في واتساب وX
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const region = import.meta.env.VITE_FUNCTIONS_REGION || "me-central2";
  if (import.meta.env.VITE_USE_EMULATORS === "true" || !projectId) return `${location.origin}/p/${post.id}`;
  return `https://${region}-${projectId}.cloudfunctions.net/share/p/${post.id}`;
}

export function LikeButton({ post, dark }: { post: Post; dark?: boolean }) {
  const { isMember } = useAuth();
  const prompt = useLoginPrompt();
  const toast = useToast();
  const [liked, setLiked] = useMyReaction(post.id);
  const [delta, setDelta] = useState(0);
  const [busy, setBusy] = useState(false);
  const count = Math.max(0, (post.counts?.likes ?? 0) + delta);

  async function toggle() {
    if (!isMember) return prompt("سجّل دخولك عشان تعجب بالمنشور.");
    if (busy) return;
    setBusy(true);
    const was = liked;
    setLiked(!was); setDelta((d) => d + (was ? -1 : 1));
    try { const r = await api.toggleReaction({ postId: post.id }); if (r.liked === was) { setLiked(r.liked); setDelta((d) => d + (was ? 1 : -1)); } }
    catch (e) { setLiked(was); setDelta((d) => d + (was ? 1 : -1)); toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }
  return (
    <button onClick={toggle} aria-pressed={liked} aria-label={liked ? "إلغاء الإعجاب" : "إعجاب"} css={action(dark, liked)}>
      <Mo.span animate={liked ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.35 }} css={css`display:inline-grid;`}>
        <Heart size={dark ? 28 : 20} fill={liked ? "currentColor" : "none"} strokeWidth={liked ? 0 : 1.8} />
      </Mo.span>
      <AnimatePresence mode="popLayout" initial={false}>
        <Mo.span key={count} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.18 }}>
          {fmtNum(count)}
        </Mo.span>
      </AnimatePresence>
    </button>
  );
}

export function CommentCount({ post, onClick, dark }: { post: Post; onClick: () => void; dark?: boolean }) {
  return (
    <button onClick={onClick} aria-label={`التعليقات (${post.counts?.comments ?? 0})`} css={action(dark)}>
      <MessageCircle size={dark ? 28 : 20} strokeWidth={1.8} /> <span>{fmtNum(post.counts?.comments)}</span>
    </button>
  );
}

export function Views({ post, dark }: { post: Post; dark?: boolean }) {
  return (
    <span css={[action(dark), css`cursor:default;&:hover{background:none;}`]} aria-label={`${post.counts?.views ?? 0} مشاهدة`}>
      <Eye size={dark ? 26 : 19} strokeWidth={1.8} /> <span>{fmtNum(post.counts?.views)}</span>
    </span>
  );
}

export function ShareButton({ post, dark }: { post: Post; dark?: boolean }) {
  const toast = useToast();
  const { isMember } = useAuth();
  const prompt = useLoginPrompt();
  async function share() {
    if (post.visibility === "members" && !isMember) return prompt();
    const url = post.visibility === "public" ? shareUrl(post) : `${location.origin}/p/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else { await navigator.clipboard.writeText(url); toast("نسخنا الرابط، شاركه مع زملاءك."); }
    } catch { /* ألغى المستخدم */ }
  }
  return <button onClick={share} aria-label="مشاركة" css={action(dark)}><Share2 size={dark ? 26 : 19} strokeWidth={1.8} /></button>;
}

const REASONS = [
  ["inappropriate", "محتوى غير لائق"], ["bullying", "تنمر أو إساءة"], ["privacy", "يكشف معلومات خاصة"], ["spam", "إزعاج أو تكرار"], ["other", "سبب آخر"],
] as const;

export function ReportButton({ targetType, targetId, compact }: { targetType: "post" | "comment"; targetId: string; compact?: boolean }) {
  const { isMember } = useAuth();
  const prompt = useLoginPrompt();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await api.reportContent({ targetType, targetId, reason, note }); toast("وصل بلاغك، شكراً لك. سيراجعه المشرفون."); setOpen(false); }
    catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }
  return (
    <>
      <button onClick={() => (isMember ? setOpen(true) : prompt())} aria-label="إبلاغ عن المحتوى"
        css={compact ? css`border:0;background:none;color:${color.muted};font-size:.8rem;padding:0;&:hover{color:${color.danger};}` : action(false)}>
        {compact ? "إبلاغ" : <Flag size={18} strokeWidth={1.8} />}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="إبلاغ عن محتوى">
        <fieldset css={css`border:0;padding:0;margin:0;display:grid;gap:8px;`}>
          <legend css={css`margin-bottom:10px;color:${color.muted};`}>وش المشكلة في هذا المحتوى؟</legend>
          {REASONS.map(([k, l]) => (
            <label key={k} css={css`display:flex;gap:10px;align-items:center;padding:12px 14px;border:1px solid ${reason === k ? color.teal : color.line};border-radius:${radius.md};cursor:pointer;background:${reason === k ? color.mist : "#fff"};`}>
              <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} /> {l}
            </label>
          ))}
        </fieldset>
        <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="تفاصيل إضافية (اختياري)" rows={3}
          css={css`width:100%;margin-top:12px;padding:12px;border:1px solid ${color.line};border-radius:${radius.md};resize:vertical;`} />
        <div css={css`margin-top:14px;`}><Button block disabled={!reason} loading={busy} onClick={send}>إرسال البلاغ</Button></div>
      </Sheet>
    </>
  );
}

const action = (dark?: boolean, on?: boolean) => css`
  display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 8px 10px; border-radius: ${radius.pill};
  color: ${on ? "#D2483A" : dark ? "#fff" : color.inkSoft}; font-size: .88rem; font-weight: 600; min-height: 40px;
  ${dark ? "flex-direction: column; gap: 2px; font-size: .78rem; text-shadow: 0 1px 4px rgba(0,0,0,.4);" : ""}
  transition: background .15s, color .15s;
  &:hover { background: ${dark ? "rgba(255,255,255,.1)" : color.mist}; }
`;
