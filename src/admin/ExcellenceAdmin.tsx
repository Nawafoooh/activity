import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/api";
import { classLabel } from "../lib/roles";
import { fmtHijri } from "../lib/format";
import { Button, Chip, ErrorState, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel } from "./kit";
import { color } from "../theme/tokens";
import type { Achievement, UserProfile } from "../lib/types";

const KINDS = [["student_of_week", "طالب الأسبوع"], ["class_of_week", "الفصل المتميز"], ["achievement", "إنجاز"], ["positive", "مشاركة إيجابية"], ["badge", "شارة"]] as const;
const CRITERIA = ["المبادرة والمشاركة الفاعلة في الأنشطة", "الالتزام والانضباط", "التفوق الدراسي والتحسن الملحوظ", "الأثر الإيجابي في زملائه", "تمثيل المدرسة في مسابقة", "جودة المشاركات في الحوارات"];

/** التكريم يدوي من المعلمين وفق معيار معلن — لا يعتمد على عدد التعليقات أو الإعجابات. */
export default function ExcellenceAdmin() {
  const { user } = useAuth();
  const toast = useToast();
  const [kind, setKind] = useState<Achievement["kind"]>("student_of_week");
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<(UserProfile & { uid: string })[]>([]);
  const [student, setStudent] = useState<(UserProfile & { uid: string }) | null>(null);
  const [className, setClassName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState(CRITERIA[0]);
  const [visibility, setVisibility] = useState<"public" | "members">("members");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [items, setItems] = useState<Achievement[] | null>(null);

  const load = () => getDocs(query(collection(db, "achievements"), where("visibility", "in", ["public", "members"]), orderBy("createdAt", "desc"), limit(40)))
    .then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Achievement))).catch(() => setItems([]));
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const t = search.trim();
    if (t.length < 2) { setResults([]); return; }
    const h = setTimeout(() => getDocs(query(collection(db, "users"), where("role", "==", "student"), orderBy("displayName"), where("displayName", ">=", t), where("displayName", "<=", t + ""), limit(8)))
      .then((s) => setResults(s.docs.map((d) => ({ uid: d.id, ...(d.data() as UserProfile) })).filter((u) => u.status === "active"))).catch(() => setResults([])), 250);
    return () => clearTimeout(h);
  }, [search]);

  async function save() {
    setErr(null);
    if (kind !== "class_of_week" && !student) return setErr("اختر الطالب.");
    if (!title.trim()) return setErr("اكتب سبب التكريم.");
    setBusy(true);
    try {
      await addDoc(collection(db, "achievements"), {
        kind, title: title.trim(), description: description.trim(), criteria, visibility,
        studentUid: student?.uid ?? null, studentId: student?.studentId ?? null, studentName: student?.displayName ?? null,
        className: kind === "class_of_week" ? className : student ? classLabel(student.grade, student.section) : null,
        weekOf: fmtHijri(new Date()), awardedBy: user!.uid, createdAt: serverTimestamp(),
      });
      toast("تم التكريم. إنجاز جديد يستحق التقدير!");
      setTitle(""); setDescription(""); setStudent(null); setSearch(""); void load();
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function remove(a: Achievement) {
    if (!confirm("حذف هذا التكريم؟")) return;
    try { await deleteDoc(doc(db, "achievements", a.id)); setItems((x) => x!.filter((y) => y.id !== a.id)); } catch (e) { toast(errorMessage(e), "error"); }
  }

  return (
    <div css={css`max-width:760px;display:grid;gap:18px;`}>
      <AdminTitle title="لوحة التميز" sub="كرّم طلابك وفق معيار تربوي واضح يظهر للجميع." />
      <div css={[panel, css`display:grid;gap:14px;`]}>
        <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>{KINDS.map(([k, l]) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{l}</Chip>)}</div>
        {kind === "class_of_week" ? (
          <Field id="cls" label="الفصل"><input id="cls" placeholder="مثال: الثاني المتوسط – فصل 3" value={className} onChange={(e) => setClassName(e.target.value)} css={inputCss} /></Field>
        ) : (
          <Field id="stu" label="الطالب" hint={student ? undefined : "اكتب أول الاسم للبحث (الطلاب المفعّلون فقط)."}>
            {student ? (
              <div css={css`display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-radius:12px;background:${color.mist};`}>
                <span><b>{student.displayName}</b> · {classLabel(student.grade, student.section)}</span>
                <Button size="sm" variant="ghost" onClick={() => setStudent(null)}>تغيير</Button>
              </div>
            ) : (
              <div css={css`position:relative;`}>
                <input id="stu" value={search} onChange={(e) => setSearch(e.target.value)} css={inputCss} autoComplete="off" />
                {results.length > 0 && (
                  <ul role="listbox" css={css`position:absolute;inset-inline:0;top:100%;z-index:5;margin:4px 0 0;padding:4px;list-style:none;background:#fff;border:1px solid ${color.line};border-radius:12px;box-shadow:0 8px 24px rgba(18,48,47,.1);`}>
                    {results.map((r) => <li key={r.uid}><button onClick={() => setStudent(r)} css={css`width:100%;text-align:start;padding:10px;border:0;background:none;border-radius:8px;&:hover{background:${color.paper};}`}>{r.displayName} <span css={css`color:${color.muted};font-size:.85rem;`}>{classLabel(r.grade, r.section)}</span></button></li>)}
                  </ul>
                )}
              </div>
            )}
          </Field>
        )}
        <Field id="atitle" label="سبب التكريم"><input id="atitle" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: مبادرة تنظيم ركن القراءة" css={inputCss} /></Field>
        <Field id="adesc" label="تفاصيل (اختياري)"><textarea id="adesc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} css={inputCss} /></Field>
        <Field id="crit" label="المعيار">
          <select id="crit" value={criteria} onChange={(e) => setCriteria(e.target.value)} css={inputCss}>{CRITERIA.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field id="vis" label="من يراه؟">
          <select id="vis" value={visibility} onChange={(e) => setVisibility(e.target.value as "public" | "members")} css={inputCss}>
            <option value="members">أعضاء المدرسة فقط (موصى به)</option><option value="public">الجميع</option>
          </select>
        </Field>
        {err && <ErrorState message={err} />}
        <Button onClick={save} loading={busy}>تكريم</Button>
      </div>
      <section css={panel}>
        <h2 css={css`font-size:1.05rem;margin-bottom:10px;`}>آخر التكريمات</h2>
        {!items ? <Skeleton h={60} /> : (
          <ul css={css`list-style:none;margin:0;padding:0;display:grid;gap:8px;`}>
            {items.map((a) => (
              <li key={a.id} css={css`display:flex;gap:10px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid ${color.line};`}>
                <span><b>{a.studentName ?? a.className}</b> — {a.title} <span css={css`color:${color.muted};font-size:.8rem;`}>{KINDS.find((k) => k[0] === a.kind)?.[1]} · {fmtHijri(a.createdAt)}</span></span>
                <Button size="sm" variant="ghost" onClick={() => remove(a)}>حذف</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
