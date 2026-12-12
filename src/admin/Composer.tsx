import { css } from "@emotion/react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { ImagePlus, X, Heading2, Quote, Pilcrow, Image as ImageIcon, ArrowUp, ArrowDown, ChevronDown } from "lucide-react";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { useCategories } from "../lib/data";
import { parseYouTube, prepareImage, setMediaVisibility, uploadPrepared, useMediaSrc, ytPoster, type Prepared } from "../lib/media";
import { Img } from "../components/MediaView";
import { errorMessage } from "../lib/api";
import { ROLE_LABEL, TYPE_LABEL } from "../lib/roles";
import { readMinutes } from "../lib/format";
import { Button, Chip, ErrorState, Field, inputCss, useToast } from "../components/ui";
import { AdminTitle, panel, Toggle } from "./kit";
import { color, radius } from "../theme/tokens";
import type { Block, Media, Post, PostType } from "../lib/types";

const TYPES: PostType[] = ["news", "announcement", "photo", "album", "video", "article", "discussion", "achievement"];
type Draft = { kind: "existing"; m: Media } | { kind: "new"; p: Prepared };

/**
 * محرر النشر السريع: نوع → صور/فيديو → عنوان → نشر. الخيارات المتقدمة مطوية.
 * الصور تُضغط إلى WebP وتُحفظ في المنصة، والفيديو رابط مقطع يوتيوب (غير مدرج).
 */
export default function Composer() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const { user, role, profile, can } = useAuth();
  const cats = useCategories();
  const [type, setType] = useState<PostType>((sp.get("type") as PostType) || "news");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [blocks, setBlocks] = useState<Block[]>([{ t: "p", text: "" }]);
  const [media, setMedia] = useState<Draft[]>([]);
  const [visibility, setVisibility] = useState<"public" | "members">("public");
  const [categoryId, setCategoryId] = useState("");
  const [featured, setFeatured] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [protect, setProtect] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [existing, setExisting] = useState<Post | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [ytUrl, setYtUrl] = useState("");
  const [vertical, setVertical] = useState(true);
  const canPublish = can("post.publish");

  useEffect(() => {
    if (!id) return;
    getDoc(doc(db, "posts", id)).then((s) => {
      if (!s.exists()) return setErr("المنشور غير موجود.");
      const p = { id: s.id, ...s.data() } as Post;
      if (p.type === "competition") return nav(`/admin/competitions/${p.id}`, { replace: true });
      setExisting(p); setType(p.type); setTitle(p.title); setBody(p.body); setExcerpt(p.excerpt ?? "");
      setBlocks(p.blocks?.length ? p.blocks : [{ t: "p", text: p.body }]);
      setMedia(p.media.map((m) => ({ kind: "existing", m }))); setVisibility(p.visibility); setCategoryId(p.categoryId ?? "");
      const v = p.media.find((m) => m.kind === "video");
      if (v?.yt) { setYtUrl(`https://youtu.be/${v.yt}`); setVertical(!v.w || !v.h || v.h > v.w); }
      setFeatured(!!p.featured); setAllowComments(p.allowComments !== false); setProtect(!!p.protected);
      if (p.status === "scheduled") setScheduleAt(toLocal(p.publishAt.toDate()));
    }).catch((e) => setErr(errorMessage(e)));
  }, [id, nav]);

  const isVideo = type === "video";
  const isArticle = type === "article";
  const maxMedia = isVideo ? 1 : type === "photo" ? 1 : isArticle ? 1 : 20;

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setErr(null);
    const list = Array.from(files).slice(0, maxMedia - media.length);
    for (const f of list) {
      setPreparing("نضغط الصورة…");
      try {
        const p = await prepareImage(f);
        setMedia((m) => [...m, { kind: "new", p }]);
      } catch (e) { setErr((e as Error).message); }
    }
    setPreparing(null);
    if (fileRef.current) fileRef.current.value = "";
    // تحويل تلقائي: أكثر من صورة = ألبوم
    if (type === "photo" && media.length + list.length > 1) setType("album");
  }

  async function save(intent: "publish" | "draft") {
    setErr(null);
    if (isArticle ? !title.trim() || !blocks.some((b) => b.t === "p" && b.text.trim()) : !title.trim() && !body.trim()) return setErr("اكتب عنواناً أو نصاً.");
    const yt = isVideo ? parseYouTube(ytUrl) : null;
    if (isVideo && !yt) return setErr("الصق رابط مقطع يوتيوب صحيح.");
    if ((type === "photo" || type === "album") && media.length === 0) return setErr("أضف صورة واحدة على الأقل.");
    setBusy(true);
    try {
      const uploaded: Media[] = [];
      if (yt) uploaded.push({ kind: "video", yt, w: vertical ? 9 : 16, h: vertical ? 16 : 9 });
      else for (const d of media) {
        if (d.kind === "existing") { uploaded.push(d.m); continue; }
        uploaded.push(await uploadPrepared(user!.uid, d.p, visibility));
      }
      if (existing && existing.visibility !== visibility) await setMediaVisibility(uploaded, visibility);
      // صور المقال داخل الكتل
      const finalBlocks: Block[] = [];
      for (const b of blocks) {
        if (b.t === "img" && b.id.startsWith("blob:")) {
          const prep = pendingBlockImages.current.get(b.id);
          if (prep) { const m = await uploadPrepared(user!.uid, prep, visibility); finalBlocks.push({ ...b, id: m.id!, thumb: m.thumb, w: m.w, h: m.h }); }
          continue;
        }
        if ((b.t === "img" && b.id) || (b.t !== "img" && b.text.trim())) finalBlocks.push(b);
      }
      const plain = isArticle ? finalBlocks.filter((b) => b.t === "p" || b.t === "q" || b.t === "h").map((b) => ("text" in b ? b.text : "")).join("\n\n") : body.trim();
      const sched = scheduleAt ? new Date(scheduleAt) : null;
      const status = intent === "draft" ? "draft" : !canPublish ? "pending" : sched && sched.getTime() > Date.now() + 60_000 ? "scheduled" : "published";
      const data: Record<string, unknown> = {
        type, title: title.trim(), body: plain.slice(0, 20000), media: uploaded, visibility, categoryId: categoryId || null,
        featured: canPublish ? featured : false, allowComments, protected: protect, status,
        publishAt: sched && status !== "draft" ? Timestamp.fromDate(sched) : existing && existing.status === "published" ? existing.publishAt : Timestamp.now(),
        updatedAt: serverTimestamp(),
      };
      if (isArticle) { data.blocks = finalBlocks; data.excerpt = (excerpt.trim() || plain.slice(0, 220)).slice(0, 300); data.readMinutes = readMinutes(plain); }
      const ref = existing ? doc(db, "posts", existing.id) : doc(collection(db, "posts"));
      if (existing) {
        await updateDoc(ref, data);
      } else {
        await setDoc(ref, {
          ...data, authorId: user!.uid, authorName: profile!.displayName, authorRole: role, authorRoleLabel: profile?.title || ROLE_LABEL[role!],
          counts: { likes: 0, comments: 0, views: 0 }, createdAt: serverTimestamp(),
        });
      }
      // قائمة النشر المجدول: أول عضو يفتح المنصة بعد الموعد ينشره
      if (status === "scheduled") await setDoc(doc(db, "schedule", ref.id), { publishAt: data.publishAt });
      else if (existing?.status === "scheduled") await deleteDoc(doc(db, "schedule", ref.id)).catch(() => {});
      toast(status === "published" ? "تم النشر." : status === "scheduled" ? "تمت جدولة المنشور." : status === "pending" ? "أُرسل المنشور للمراجعة." : "حُفظت المسودة.");
      nav("/admin/content", { replace: true });
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  const pendingBlockImages = useRef(new Map<string, Prepared>());
  async function addBlockImage(i: number, f: File) {
    try {
      const p = await prepareImage(f);
      pendingBlockImages.current.set(p.previewUrl, p);
      setBlocks((bs) => bs.map((b, j) => (j === i ? { t: "img", id: p.previewUrl, w: p.w, h: p.h, caption: "" } : b)));
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <div css={css`max-width:760px;`}>
      <AdminTitle title={existing ? "تعديل منشور" : "منشور جديد"} sub={!canPublish ? "منشورك بيروح للمراجعة قبل ظهوره." : undefined} />
      <div css={css`display:grid;gap:18px;`}>
        <div role="radiogroup" aria-label="نوع المنشور" css={css`display:flex;gap:8px;flex-wrap:wrap;`}>
          {TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => { if (!existing) setType(t); }}>{TYPE_LABEL[t]}</Chip>)}
        </div>

        {isVideo && (
          <div css={[panel, css`display:grid;gap:12px;`]}>
            <Field id="yt" label="رابط المقطع على يوتيوب" hint="ارفع المقطع على قناة المدرسة كـ «غير مدرج» (Unlisted) ثم الصق رابطه هنا.">
              <input id="yt" dir="ltr" inputMode="url" value={ytUrl} onChange={(e) => setYtUrl(e.target.value)} placeholder="https://youtube.com/shorts/…" css={inputCss} />
            </Field>
            <Toggle checked={vertical} onChange={setVertical} label="مقطع عمودي (Shorts)" hint="يظهر في قسم المقاطع القصيرة بملء الشاشة." />
            {parseYouTube(ytUrl) && <img src={ytPoster(parseYouTube(ytUrl)!)} alt="" css={css`border-radius:${radius.md};max-height:200px;width:auto;justify-self:start;`} />}
          </div>
        )}
        {!isArticle && !isVideo && (
          <div css={panel}>
            <input ref={fileRef} type="file" hidden multiple={type !== "photo"} accept="image/*" onChange={(e) => addFiles(e.target.files)} />
            {media.length > 0 && (
              <div css={css`display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin-bottom:12px;`}>
                {media.map((d, i) => {
                  return (
                    <div key={i} css={css`position:relative;aspect-ratio:1;border-radius:${radius.sm};overflow:hidden;background:${color.mist};`}>
                      {d.kind === "existing" ? <Img m={d.m} ratio="1/1" /> : <img src={d.p.previewUrl} alt="" css={css`width:100%;height:100%;object-fit:cover;`} />}
                      <button onClick={() => setMedia((m) => m.filter((_, j) => j !== i))} aria-label="إزالة" css={css`position:absolute;top:4px;inset-inline-end:4px;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;`}><X size={14} /></button>
                    </div>
                  );
                })}
              </div>
            )}
            {media.length < maxMedia && (
              <button onClick={() => fileRef.current?.click()} disabled={!!preparing}
                css={css`width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;padding:${media.length ? "14px" : "30px"} 16px;border:1.5px dashed ${color.mistDeep};border-radius:${radius.md};background:${color.paper};color:${color.tealDeep};font-weight:700;`}>
                <ImagePlus size={28} />
                {preparing ?? (media.length ? "أضف صوراً أخرى" : "صوّر أو اختر صوراً")}
              </button>
            )}
            {(type === "news" || type === "announcement" || type === "discussion" || type === "achievement") && media.length === 0 && <p css={css`font-size:.8rem;color:${color.muted};margin-top:6px;`}>الصور اختيارية لهذا النوع.</p>}
          </div>
        )}

        <Field id="title" label={type === "discussion" ? "سؤال النقاش" : "العنوان"}>
          <input id="title" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} css={[inputCss, css`font-size:1.1rem;font-weight:600;`]}
            placeholder={type === "discussion" ? "مثال: كيف تجعل مدرستك أفضل؟" : "عنوان واضح ومختصر"} />
        </Field>

        {isArticle ? (
          <>
            <Field id="excerpt" label="مقدمة قصيرة" hint="تظهر في المجلة وروابط المشاركة.">
              <textarea id="excerpt" rows={2} value={excerpt} maxLength={300} onChange={(e) => setExcerpt(e.target.value)} css={inputCss} />
            </Field>
            <Field id="cover" label="صورة الغلاف (اختيارية)">
              <div>
                <input ref={fileRef} id="cover" type="file" accept="image/*" hidden onChange={(e) => { setMedia([]); void addFiles(e.target.files); }} />
                {media[0] ? <div css={css`position:relative;border-radius:${radius.md};overflow:hidden;max-height:220px;`}>{media[0].kind === "existing" ? <Img m={media[0].m} ratio="16/9" full /> : <img src={media[0].p.previewUrl} alt="" css={css`max-height:220px;width:100%;object-fit:cover;`} />}<button onClick={() => setMedia([])} css={css`position:absolute;top:8px;inset-inline-end:8px;border:0;border-radius:99px;padding:4px 10px;background:rgba(0,0,0,.6);color:#fff;`}>إزالة</button></div>
                  : <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={!!preparing}><ImagePlus size={17} /> اختر صورة</Button>}
              </div>
            </Field>
            <BlockEditor blocks={blocks} setBlocks={setBlocks} onImage={addBlockImage} />
          </>
        ) : (
          <Field id="body" label="النص">
            <textarea id="body" rows={type === "announcement" || type === "news" ? 6 : 3} value={body} onChange={(e) => setBody(e.target.value)} css={inputCss} />
          </Field>
        )}

        <div css={panel}>
          <button onClick={() => setAdvanced((a) => !a)} aria-expanded={advanced} css={css`display:flex;width:100%;justify-content:space-between;align-items:center;border:0;background:none;padding:0;font-weight:700;`}>
            خيارات النشر <ChevronDown size={18} css={css`transition:transform .2s;transform:rotate(${advanced ? 180 : 0}deg);`} />
          </button>
          {advanced && (
            <div css={css`display:grid;gap:12px;margin-top:14px;`}>
              <Toggle checked={visibility === "members"} onChange={(v) => setVisibility(v ? "members" : "public")} label="للأعضاء فقط" hint="لا يراه الزوار غير المسجلين. يُنصح به لصور الطلاب." />
              <Toggle checked={protect} onChange={setProtect} label="محتوى محمي" hint="علامة مائية باسم المشاهد، وإخفاء عند مغادرة الصفحة، وتعطيل النسخ." />
              <Toggle checked={allowComments} onChange={setAllowComments} label="السماح بالتعليقات" />
              {canPublish && <Toggle checked={featured} onChange={setFeatured} label="تثبيت في أبرز الأخبار" />}
              {cats.length > 0 && (
                <Field id="cat" label="التصنيف">
                  <select id="cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} css={inputCss}>
                    <option value="">بدون تصنيف</option>
                    {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
              )}
              {canPublish && (
                <Field id="sched" label="جدولة النشر" hint="اتركه فارغاً للنشر الآن. يظهر المنشور تلقائياً بعد موعده عند أول زيارة لأي عضو.">
                  <input id="sched" type="datetime-local" value={scheduleAt} min={toLocal(new Date())} onChange={(e) => setScheduleAt(e.target.value)} css={inputCss} />
                </Field>
              )}
            </div>
          )}
        </div>

        {err && <ErrorState message={err} />}
        <div css={css`display:flex;gap:10px;position:sticky;bottom:0;padding:12px 0 calc(12px + var(--safe-bottom));background:${color.paper};`}>
          <Button size="lg" onClick={() => save("publish")} loading={busy} disabled={!!preparing} css={css`flex:1;`}>
            {!canPublish ? "أرسل للمراجعة" : scheduleAt ? "جدولة" : existing?.status === "published" ? "حفظ التعديلات" : "انشر الآن"}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => save("draft")} disabled={busy || !!preparing}>مسودة</Button>
        </div>
      </div>
    </div>
  );
}

function BlockEditor({ blocks, setBlocks, onImage }: { blocks: Block[]; setBlocks: React.Dispatch<React.SetStateAction<Block[]>>; onImage: (i: number, f: File) => void }) {
  const update = (i: number, patch: Partial<Block>) => setBlocks((bs) => bs.map((b, j) => (j === i ? ({ ...b, ...patch } as Block) : b)));
  const move = (i: number, d: number) => setBlocks((bs) => { const c = [...bs]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c; });
  const add = (t: Block["t"]) => setBlocks((bs) => [...bs, t === "img" ? { t, id: "" } : t === "q" ? { t, text: "", cite: "" } : { t, text: "" }]);
  return (
    <div css={css`display:grid;gap:10px;`}>
      <span css={css`font-weight:600;font-size:.92rem;`}>متن المقال</span>
      {blocks.map((b, i) => (
        <div key={i} css={css`display:grid;grid-template-columns:1fr auto;gap:6px;align-items:start;`}>
          {b.t === "img" ? (
            <div css={css`display:grid;gap:6px;`}>
              {b.id ? <BlockImg id={b.id} />
                : <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onImage(i, e.target.files[0])} css={inputCss} aria-label="صورة داخل المقال" />}
              <input placeholder="وصف الصورة (اختياري)" value={b.caption ?? ""} onChange={(e) => update(i, { caption: e.target.value })} css={inputCss} />
            </div>
          ) : (
            <div css={css`display:grid;gap:6px;`}>
              <textarea aria-label={b.t === "h" ? "عنوان فرعي" : b.t === "q" ? "اقتباس" : "فقرة"} rows={b.t === "p" ? 4 : 2} value={b.text} onChange={(e) => update(i, { text: e.target.value })}
                placeholder={b.t === "h" ? "عنوان فرعي" : b.t === "q" ? "نص الاقتباس" : "اكتب الفقرة…"}
                css={[inputCss, b.t === "h" ? css`font-weight:700;font-size:1.1rem;` : b.t === "q" ? css`border-inline-start:3px solid ${color.teal};` : css`font-family:"Noto Naskh Arabic",serif;line-height:1.9;`]} />
              {b.t === "q" && <input placeholder="القائل (اختياري)" value={b.cite ?? ""} onChange={(e) => update(i, { cite: e.target.value })} css={inputCss} />}
            </div>
          )}
          <div css={css`display:grid;gap:2px;`}>
            <button aria-label="أعلى" disabled={i === 0} onClick={() => move(i, -1)} css={mini}><ArrowUp size={15} /></button>
            <button aria-label="أسفل" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} css={mini}><ArrowDown size={15} /></button>
            <button aria-label="حذف" onClick={() => setBlocks((bs) => bs.filter((_, j) => j !== i))} css={mini}><X size={15} /></button>
          </div>
        </div>
      ))}
      <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>
        <Button size="sm" variant="quiet" onClick={() => add("p")}><Pilcrow size={15} /> فقرة</Button>
        <Button size="sm" variant="quiet" onClick={() => add("h")}><Heading2 size={15} /> عنوان</Button>
        <Button size="sm" variant="quiet" onClick={() => add("q")}><Quote size={15} /> اقتباس</Button>
        <Button size="sm" variant="quiet" onClick={() => add("img")}><ImageIcon size={15} /> صورة</Button>
      </div>
    </div>
  );
}
const mini = css`display:grid;place-items:center;width:30px;height:30px;border:1px solid ${color.line};border-radius:8px;background:#fff;color:${color.muted};&:disabled{opacity:.35;}`;
const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function BlockImg({ id }: { id: string }) {
  const { src } = useMediaSrc(id.startsWith("blob:") ? null : id);
  const url = id.startsWith("blob:") ? id : src;
  return url ? <img src={url} alt="" css={css`border-radius:${radius.md};max-height:220px;object-fit:cover;width:100%;`} />
    : <div css={css`height:120px;border-radius:${radius.md};background:${color.mist};`} />;
}
