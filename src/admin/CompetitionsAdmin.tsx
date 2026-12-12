import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { ExternalLink, Plus, Trash2, X } from "lucide-react";
import { db } from "../lib/firebase";
import { announceWinners, deleteCompetition, errorMessage, saveCompetition, type CompetitionInput } from "../lib/api";
import { fmtHijriShort, fmtRelative } from "../lib/format";
import { Button, Chip, EmptyState, ErrorState, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { competitionPhase } from "../components/CompetitionEntry";
import { AdminTitle, panel, table, scrollX, Toggle } from "./kit";
import { color } from "../theme/tokens";
import type { Post } from "../lib/types";

export default function CompetitionsAdmin() {
  return (
    <Routes>
      <Route index element={<List />} />
      <Route path="new" element={<Editor />} />
      <Route path=":id" element={<Editor />} />
    </Routes>
  );
}

function List() {
  const [items, setItems] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    getDocs(query(collection(db, "posts"), where("status", "==", "published"), where("visibility", "in", ["public", "members"]), where("type", "==", "competition"), orderBy("publishAt", "desc"), limit(50)))
      .then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Post))).catch((e) => setErr(errorMessage(e)));
  }, []);
  const phaseLabel = { upcoming: "قادمة", active: "قائمة", ended: "منتهية" };
  return (
    <div css={css`max-width:900px;`}>
      <AdminTitle title="المسابقات" action={<Link to="/admin/competitions/new"><Button><Plus size={17} /> مسابقة جديدة</Button></Link>} />
      {err && <ErrorState message={err} />}
      {!items ? <Skeleton h={100} /> : !items.length ? <EmptyState title="لا توجد مسابقات" body="ابدأ بسؤال اليوم!" /> : (
        <div css={css`display:grid;gap:10px;`}>
          {items.map((p) => (
            <Link key={p.id} to={`/admin/competitions/${p.id}`} css={[panel, css`display:flex;gap:12px;align-items:center;padding:14px 16px;&:hover{border-color:${color.mistDeep};}`]}>
              <div css={css`flex:1;display:grid;gap:2px;`}>
                <span css={css`font-weight:700;`}>{p.title}</span>
                <span css={css`font-size:.8rem;color:${color.muted};`}>{phaseLabel[competitionPhase(p)]} · {p.competition!.entriesCount} مشارك · ينتهي {fmtHijriShort(p.competition!.endsAt)}</span>
              </div>
              {p.competition!.announced ? <Chip tone="date">أُعلن الفائز</Chip> : competitionPhase(p) === "ended" && <Chip>بانتظار الإعلان</Chip>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function Editor() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [post, setPost] = useState<Post | null>(null);
  const [kind, setKind] = useState<"quiz" | "poll" | "challenge">("quiz");
  const [topic, setTopic] = useState("daily");
  const [title, setTitle] = useState("سؤال اليوم");
  const [question, setQuestion] = useState("");
  const [body, setBody] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [answer, setAnswer] = useState(0);
  const now = new Date();
  const [startsAt, setStartsAt] = useState(toLocal(now));
  const [endsAt, setEndsAt] = useState(toLocal(new Date(now.getTime() + 12 * 3600_000)));
  const [visibility, setVisibility] = useState<"public" | "members">("public");
  const [allowComments, setAllowComments] = useState(false);
  const [featured, setFeatured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([getDoc(doc(db, "posts", id)), getDoc(doc(db, "competitions", id))]).then(([s, k]) => {
      if (!s.exists()) return setErr("المسابقة غير موجودة.");
      const p = { id: s.id, ...s.data() } as Post;
      const c = p.competition!;
      setPost(p); setKind(c.kind); setTopic(c.topic); setTitle(p.title); setQuestion(c.question); setBody(p.body);
      setOptions(c.options.map((o) => o.label)); setStartsAt(toLocal(c.startsAt.toDate())); setEndsAt(toLocal(c.endsAt.toDate()));
      setVisibility(p.visibility); setAllowComments(!!p.allowComments); setFeatured(!!p.featured);
      const key = k.data()?.answerKey as string | undefined;
      if (key) setAnswer(c.options.findIndex((o) => o.id === key));
    }).catch((e) => setErr(errorMessage(e)));
  }, [id]);

  async function save() {
    setErr(null); setBusy(true);
    try {
      const r = await saveCompetition({
        postId: id, kind, topic: topic as CompetitionInput["topic"], title, question, body, visibility, allowComments, featured,
        options: kind === "challenge" ? [] : options.map((o) => o.trim()).filter(Boolean),
        answerIndex: kind === "quiz" ? answer : undefined,
        startsAt: new Date(startsAt).getTime(), endsAt: new Date(endsAt).getTime(),
      });
      toast("حُفظت المسابقة ونُشرت.");
      nav(`/admin/competitions/${r.postId}`, { replace: true });
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  const locked = (post?.competition?.entriesCount ?? 0) > 0;

  async function remove() {
    if (!post) return;
    const n = post.competition?.entriesCount ?? 0;
    if (!confirm(`حذف "${post.title}" نهائياً${n ? ` مع ${n} مشاركة` : ""}؟ لا يمكن التراجع.`)) return;
    setErr(null); setBusy(true);
    try { await deleteCompetition(post); toast("حُذفت المسابقة."); nav("/admin/competitions", { replace: true }); }
    catch (e) { setErr(errorMessage(e)); setBusy(false); }
  }

  return (
    <div css={css`max-width:760px;display:grid;gap:18px;`}>
      <AdminTitle title={id ? "إدارة المسابقة" : "مسابقة جديدة"}
        sub={locked ? "بدأت المشاركات، فالسؤال والخيارات مقفلة حتى تبقى المنافسة عادلة. العنوان والتفاصيل والمواعيد قابلة للتعديل، ولتغيير السؤال احذف المسابقة وأنشئ غيرها." : undefined}
        action={post ? <Link to={`/competitions/${post.id}`}><Button variant="secondary" size="sm"><ExternalLink size={15} /> عرض في المنصة</Button></Link> : undefined} />
      <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>
        {([["quiz", "سؤال بإجابة صحيحة"], ["poll", "تصويت"], ["challenge", "تحدٍ بإجابة مكتوبة"]] as const).map(([k, l]) => <Chip key={k} active={kind === k} onClick={() => !locked && setKind(k)}>{l}</Chip>)}
      </div>
      <Field id="topic" label="نوع المسابقة">
        <select id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} css={inputCss}>
          <option value="daily">سؤال اليوم (يظهر في الرئيسية)</option><option value="cultural">ثقافية</option><option value="english">تحدي اللغة الإنجليزية</option><option value="science">تحدي علمي</option><option value="general">عامة</option>
        </select>
      </Field>
      <Field id="ctitle" label="العنوان"><input id="ctitle" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} css={inputCss} /></Field>
      <Field id="q" label="السؤال"><textarea id="q" rows={2} disabled={locked} value={question} onChange={(e) => setQuestion(e.target.value)} css={inputCss} /></Field>
      <Field id="cbody" label="تفاصيل وشروط (اختياري)"><textarea id="cbody" rows={3} value={body} onChange={(e) => setBody(e.target.value)} css={inputCss} /></Field>
      {kind !== "challenge" && (
        <fieldset css={css`border:0;padding:0;margin:0;display:grid;gap:8px;`}>
          <legend css={css`font-weight:600;font-size:.92rem;margin-bottom:6px;`}>الخيارات{kind === "quiz" && " — اختر الإجابة الصحيحة"}</legend>
          {options.map((o, i) => (
            <div key={i} css={css`display:flex;gap:8px;align-items:center;`}>
              {kind === "quiz" && <input type="radio" name="answer" aria-label={`الخيار ${i + 1} هو الصحيح`} checked={answer === i} onChange={() => setAnswer(i)} disabled={locked} />}
              <input value={o} disabled={locked} onChange={(e) => setOptions((os) => os.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`الخيار ${i + 1}`} css={inputCss} />
              {options.length > 2 && !locked && <button aria-label="حذف الخيار" onClick={() => setOptions((os) => os.filter((_, j) => j !== i))} css={css`border:0;background:none;color:${color.muted};`}><X size={18} /></button>}
            </div>
          ))}
          {options.length < 6 && !locked && <Button size="sm" variant="quiet" onClick={() => setOptions((o) => [...o, ""])}><Plus size={15} /> خيار</Button>}
          {kind === "quiz" && <p css={css`font-size:.8rem;color:${color.muted};`}>الإجابة الصحيحة تُحفظ بشكل منفصل ولا تصل لأجهزة الطلاب حتى إعلان النتيجة.</p>}
        </fieldset>
      )}
      <div css={css`display:grid;gap:12px;grid-template-columns:1fr 1fr;`}>
        <Field id="sa" label="تبدأ"><input id="sa" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} css={inputCss} /></Field>
        <Field id="ea" label="تنتهي"><input id="ea" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} css={inputCss} /></Field>
      </div>
      <div css={panel}>
        <Toggle checked={visibility === "members"} onChange={(v) => setVisibility(v ? "members" : "public")} label="للأعضاء فقط" />
        <Toggle checked={allowComments} onChange={setAllowComments} label="فتح النقاش في التعليقات" />
        <Toggle checked={featured} onChange={setFeatured} label="تثبيت في أبرز الأخبار" />
      </div>
      {err && <ErrorState message={err} />}
      <div css={css`display:flex;gap:10px;flex-wrap:wrap;align-items:center;`}>
        <Button size="lg" onClick={save} loading={busy}>{id ? "حفظ التعديلات" : "نشر المسابقة"}</Button>
        {post && <Button size="lg" variant="danger" onClick={remove} disabled={busy}><Trash2 size={17} /> حذف المسابقة</Button>}
      </div>
      {post && <Entries post={post} />}
    </div>
  );
}

interface Entry { id: string; uid: string; name: string; className: string | null; answer: string; role: string; createdAt: import("firebase/firestore").Timestamp }

function Entries({ post }: { post: Post }) {
  const toast = useToast();
  const c = post.competition!;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    getDocs(query(collection(db, "competition_entries"), where("postId", "==", post.id), orderBy("createdAt", "asc"), limit(500)))
      .then((s) => setEntries(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Entry))).catch(() => setEntries([]));
    getDoc(doc(db, "competitions", post.id)).then((k) => setKey((k.data()?.answerKey as string) ?? null)).catch(() => {});
  }, [post.id]);
  const ended = competitionPhase(post) === "ended";
  const label = (a: string) => c.options.find((o) => o.id === a)?.label ?? a;

  async function announce(mode: "draw" | "manual") {
    setBusy(true);
    try {
      const r = await announceWinners(post, mode, { count, uids: mode === "manual" ? picked : undefined });
      toast(r.winners.length ? `أُعلن الفائزون: ${r.winners.map((w) => w.name).join("، ")}` : "لا توجد إجابات صحيحة للسحب.");
    } catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }

  return (
    <section css={[panel, css`display:grid;gap:12px;`]}>
      <h2 css={css`font-size:1.1rem;`}>المشاركات ({entries?.length ?? "…"})</h2>
      {c.announced && <p css={css`color:${color.date};font-weight:700;`}>الفائزون: {c.winners.map((w) => w.name).join("، ") || "لا أحد"}</p>}
      {ended && !c.announced && (
        <div css={css`display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px;border-radius:12px;background:${color.dateWash};`}>
          {c.kind === "quiz" && (
            <>
              <label htmlFor="cnt" css={css`font-size:.9rem;`}>عدد الفائزين</label>
              <input id="cnt" type="number" min={1} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} css={[inputCss, css`width:80px;min-height:38px;`]} />
              <Button size="sm" onClick={() => announce("draw")} loading={busy}>سحب عشوائي من الإجابات الصحيحة</Button>
            </>
          )}
          {c.kind !== "poll" && <Button size="sm" variant="secondary" disabled={!picked.length} onClick={() => announce("manual")}>إعلان المختارين ({picked.length})</Button>}
          {c.kind === "poll" && <p css={css`font-size:.9rem;`}>نتيجة التصويت ظاهرة للجميع تلقائياً.</p>}
        </div>
      )}
      {!entries ? <Skeleton h={60} /> : !entries.length ? <p css={css`color:${color.muted};`}>لا مشاركات بعد.</p> : (
        <div css={scrollX}>
          <table css={table}>
            <thead><tr>{c.kind !== "poll" && <th aria-label="اختيار" />}<th>الاسم</th><th>الفصل</th><th>الإجابة</th>{c.kind === "quiz" && <th>صحيحة</th>}<th>الوقت</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  {c.kind !== "poll" && <td><input type="checkbox" aria-label={`اختيار ${e.name}`} disabled={!ended || c.announced} checked={picked.includes(e.uid)} onChange={(ev) => setPicked((p) => (ev.target.checked ? [...p, e.uid] : p.filter((x) => x !== e.uid)))} /></td>}
                  <td>{e.name}{e.role !== "student" && <span css={css`color:${color.muted};font-size:.75rem;`}> (منسوب)</span>}</td>
                  <td>{e.className ?? "—"}</td>
                  <td css={css`max-width:320px;white-space:pre-wrap;`}>{c.kind === "challenge" ? e.answer : label(e.answer)}</td>
                  {c.kind === "quiz" && <td>{e.answer === key ? "صحيحة" : "خاطئة"}</td>}
                  <td css={css`white-space:nowrap;color:${color.muted};`}>{fmtRelative(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
