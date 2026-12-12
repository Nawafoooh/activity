import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import * as Mo from "motion/react-m";
import { Check, Clock, Trophy } from "lucide-react";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { errorMessage, submitCompetitionEntry } from "../lib/api";
import { fmtCountdown, fmtNum } from "../lib/format";
import { useLoginPrompt } from "./LoginPrompt";
import { Button, useToast } from "./ui";
import { color, radius } from "../theme/tokens";
import type { Post } from "../lib/types";

export function competitionPhase(p: Post): "upcoming" | "active" | "ended" {
  const c = p.competition!;
  const now = Date.now();
  if (now < c.startsAt.toMillis()) return "upcoming";
  if (now > c.endsAt.toMillis()) return "ended";
  return "active";
}

/** نموذج المشاركة: اختيار من متعدد للأسئلة والتصويت، ونص للتحديات. يتحقق الخادم من الموعد والتكرار. */
export function CompetitionEntry({ post, compact }: { post: Post; compact?: boolean }) {
  const c = post.competition!;
  const { user, isMember } = useAuth();
  const prompt = useLoginPrompt();
  const toast = useToast();
  const [mine, setMine] = useState<{ answer: string } | null | undefined>(undefined);
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const phase = competitionPhase(post);

  useEffect(() => {
    if (!user || !isMember) { setMine(null); return; }
    getDoc(doc(db, "competition_entries", `${post.id}_${user.uid}`)).then((s) => setMine(s.exists() ? (s.data() as { answer: string }) : null)).catch(() => setMine(null));
  }, [post.id, user, isMember]);

  async function submit() {
    if (!isMember) return prompt("سجّل دخولك عشان تشارك في المسابقة.");
    setBusy(true);
    try {
      const answer = c.kind === "challenge" ? text : choice;
      await submitCompetitionEntry(post, answer);
      setMine({ answer });
      toast(c.kind === "poll" ? "وصل صوتك، شكراً لمشاركتك." : "سجلنا مشاركتك. بالتوفيق!");
    } catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }

  const total = c.tally ? Object.values(c.tally).reduce((a, b) => a + b, 0) : 0;
  const showTally = c.kind === "poll" && (mine || phase === "ended");

  return (
    <div css={css`display:grid;gap:12px;`}>
      {!compact && <p dir="auto" css={css`font-size:1.15rem;font-weight:700;line-height:1.55;`}>{c.question}</p>}

      {c.kind !== "challenge" && (
        <div role="radiogroup" aria-label={c.question} css={css`display:grid;gap:8px;`}>
          {c.options.map((o) => {
            const sel = (mine?.answer ?? choice) === o.id;
            const pct = total ? Math.round(((c.tally?.[o.id] ?? 0) / total) * 100) : 0;
            const correct = c.announced && c.revealedAnswer === o.id;
            const disabled = !!mine || phase !== "active";
            return (
              <button key={o.id} role="radio" aria-checked={sel} disabled={disabled} onClick={() => setChoice(o.id)}
                css={css`
                  position:relative;overflow:hidden;display:flex;align-items:center;gap:10px;text-align:start;padding:12px 14px;min-height:48px;
                  border-radius:${radius.md};border:1.5px solid ${correct ? color.success : sel ? color.teal : color.line};
                  background:${sel && !showTally ? color.mist : "#fff"};font-weight:600;transition:border-color .15s,background .15s;
                  &:disabled{cursor:default;}
                  &:hover:not(:disabled){border-color:${color.teal};}
                `}>
                {showTally && <Mo.span initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: .6 }} css={css`position:absolute;inset-block:0;inset-inline-start:0;background:${color.mist};z-index:0;`} />}
                <span css={css`position:relative;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;flex-shrink:0;border:1.5px solid ${sel ? color.teal : color.mistDeep};background:${sel ? color.teal : "#fff"};color:#fff;`}>
                  {sel && <Check size={14} strokeWidth={3} />}
                </span>
                <span dir="auto" css={css`position:relative;flex:1;text-align:start;`}>{o.label}</span>
                {showTally && <span css={css`position:relative;font-size:.85rem;color:${color.tealDeep};`}>{pct}%</span>}
                {correct && <span css={css`position:relative;font-size:.8rem;color:${color.success};`}>الإجابة الصحيحة</span>}
              </button>
            );
          })}
        </div>
      )}

      {c.kind === "challenge" && !mine && phase === "active" && (
        <>
          <label htmlFor={`ans-${post.id}`} className="sr-only">إجابتك</label>
          <textarea id={`ans-${post.id}`} rows={4} value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} placeholder="خلّنا نشوف إبداعك…"
            css={css`width:100%;padding:12px 14px;border:1px solid ${color.line};border-radius:${radius.md};resize:vertical;`} />
        </>
      )}

      <div css={css`display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;`}>
        <span css={css`display:inline-flex;gap:6px;align-items:center;font-size:.82rem;color:${color.muted};`}>
          <Clock size={14} aria-hidden />
          {phase === "upcoming" ? `تبدأ بعد ${fmtCountdown(c.startsAt)}` : phase === "active" ? `باقي ${fmtCountdown(c.endsAt)}` : "انتهت المسابقة"}
          {" · "}{fmtNum(c.entriesCount)} مشارك
        </span>
        {mine === undefined ? null : mine ? (
          <span css={css`display:inline-flex;gap:6px;align-items:center;font-weight:700;color:${color.success};font-size:.9rem;`}><Check size={16} /> شاركت</span>
        ) : phase === "active" ? (
          <Button size="sm" onClick={submit} loading={busy} disabled={c.kind === "challenge" ? text.trim().length < 2 : !choice}>
            {c.kind === "poll" ? "صوّت" : "أرسل إجابتك"}
          </Button>
        ) : null}
      </div>

      {c.announced && c.winners.length > 0 && (
        <div css={css`padding:12px 14px;border-radius:${radius.md};background:${color.dateWash};`}>
          <p css={css`display:flex;gap:6px;align-items:center;font-weight:700;color:${color.date};margin-bottom:6px;`}><Trophy size={16} /> الفائزون</p>
          <ul css={css`margin:0;padding:0 18px 0 0;`}>
            {c.winners.map((w) => <li key={w.uid}>{w.name}{w.className ? ` — ${w.className}` : ""}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
