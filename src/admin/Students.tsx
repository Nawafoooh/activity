import { css } from "@emotion/react";
import { useCallback, useEffect, useState } from "react";
import { collection, doc, getDocs, limit, orderBy, query, startAfter, updateDoc, serverTimestamp, where, type DocumentSnapshot } from "firebase/firestore";
import { Printer, Upload } from "lucide-react";
import { db } from "../lib/firebase";
import { api, errorMessage } from "../lib/api";
import { GRADE_LABEL } from "../lib/roles";
import { Button, Chip, ErrorState, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel, table, scrollX } from "./kit";
import { color } from "../theme/tokens";

interface Row { id: string; fullName: string; phone: string; grade: string; section: string; guardianConsent: boolean; claimedBy: string | null; active: boolean }
type Result = { row: number; fullName: string; code?: string; error?: string };

/** سجل الطلاب المعتمد: استيراد من Excel/CSV، رموز تسجيل للطباعة، متابعة التفعيل. */
export default function Students() {
  const toast = useToast();
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [grade, setGrade] = useState("1");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [more, setMore] = useState(false);

  const load = useCallback(async (reset: boolean) => {
    const q = query(collection(db, "students"), where("grade", "==", grade), orderBy("section"), orderBy("fullName"), ...(reset || !cursor ? [] : [startAfter(cursor)]), limit(100));
    try {
      const s = await getDocs(q);
      const page = s.docs.map((d) => ({ id: d.id, ...d.data() }) as Row);
      setRows((r) => (reset ? page : [...(r ?? []), ...page]));
      setCursor(s.docs[s.docs.length - 1] ?? null); setMore(s.docs.length === 100);
    } catch (e) { setErr(errorMessage(e)); }
  }, [grade, cursor]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setRows(null); setCursor(null); void load(true); }, [grade]);

  function parse(text: string) {
    return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      .map((l) => l.split(/[,\t;]/).map((c) => c.trim()))
      .filter((c) => !/الاسم|name/i.test(c[0]))
      .map(([fullName, phone, g, section, consent]) => ({ fullName, phone, grade: g, section, guardianConsent: /^(نعم|yes|1|true)$/i.test(consent ?? "") }));
  }
  async function importRows() {
    setErr(null);
    const parsed = parse(csv);
    if (!parsed.length) return setErr("الصق بيانات الطلاب أولاً.");
    setBusy(true);
    try {
      const all: Result[] = [];
      for (let i = 0; i < parsed.length; i += 500) {
        const r = await api.importStudents({ rows: parsed.slice(i, i + 500) });
        all.push(...r.results.map((x) => ({ ...x, row: x.row + i })));
      }
      setResults(all); setCsv(""); void load(true);
      toast(`عولج ${all.length} طالب.`);
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function regen(r: Row) {
    try { const { code } = await api.regenerateStudentCode({ studentId: r.id }); setResults([{ row: 1, fullName: r.fullName, code }]); toast("صدر رمز جديد. الرمز القديم لم يعد صالحاً."); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  async function consent(r: Row, v: boolean) {
    try { await updateDoc(doc(db, "students", r.id), { guardianConsent: v, updatedAt: serverTimestamp() }); setRows((rs) => rs!.map((x) => (x.id === r.id ? { ...x, guardianConsent: v } : x))); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  async function suspend(r: Row) {
    if (!r.claimedBy || !confirm(`إيقاف حساب ${r.fullName}؟`)) return;
    try { await api.setUserStatus({ uid: r.claimedBy, status: "suspended", reason: "إيقاف من سجل الطلاب" }); toast("أوقف الحساب."); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  const mask = (p: string) => p.slice(0, 6) + "•••" + p.slice(-3);

  return (
    <div css={css`max-width:1000px;display:grid;gap:18px;`}>
      <AdminTitle title="سجل الطلاب" sub="الطالب لا يستطيع تفعيل حسابه إلا إذا كان رقمه ورمزه هنا." />
      <section css={[panel, css`display:grid;gap:12px;`]}>
        <h2 css={css`font-size:1.05rem;`}>استيراد الطلاب</h2>
        <p css={css`font-size:.88rem;color:${color.muted};`}>انسخ من Excel أو نور الأعمدة بهذا الترتيب: الاسم الكامل، الجوال، الصف (1 أو 2 أو 3)، الفصل، موافقة ولي الأمر (نعم/لا). صف لكل طالب.</p>
        <Field id="csv" label="بيانات الطلاب">
          <textarea id="csv" rows={6} dir="auto" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"محمد أحمد العتيبي\t0550000000\t2\t3\tنعم"} css={[inputCss, css`font-family:ui-monospace,monospace;font-size:.85rem;`]} />
        </Field>
        {err && <ErrorState message={err} />}
        <Button onClick={importRows} loading={busy}><Upload size={17} /> استيراد وإصدار الرموز</Button>
      </section>

      {results && (
        <section css={[panel, css`@media print{border:0;}`]} id="codes">
          <div css={css`display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;`}>
            <h2 css={css`font-size:1.05rem;`}>رموز التسجيل</h2>
            <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer size={16} /> طباعة</Button>
          </div>
          <p css={css`font-size:.85rem;color:${color.danger};margin-bottom:10px;`}>تظهر الرموز مرة واحدة فقط ولا تُحفظ في النظام. اطبعها أو انسخها الآن وسلّم كل طالب رمزه.</p>
          <div css={scrollX}>
            <table css={table}>
              <thead><tr><th>#</th><th>الطالب</th><th>الرمز</th></tr></thead>
              <tbody>{results.map((r) => <tr key={r.row}><td>{r.row}</td><td>{r.fullName}</td><td>{r.code ? <code dir="ltr" css={css`font-size:1.05rem;font-weight:700;letter-spacing:.12em;`}>{r.code}</code> : <span css={css`color:${color.danger};`}>{r.error}</span>}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      <section css={panel}>
        <div css={css`display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;`}>{Object.entries(GRADE_LABEL).map(([k, v]) => <Chip key={k} active={grade === k} onClick={() => setGrade(k)}>{v}</Chip>)}</div>
        {!rows ? <Skeleton h={80} /> : !rows.length ? <p css={css`color:${color.muted};`}>لا يوجد طلاب في هذا الصف.</p> : (
          <div css={scrollX}>
            <table css={table}>
              <thead><tr><th>الاسم</th><th>الفصل</th><th>الجوال</th><th>موافقة ولي الأمر</th><th>الحالة</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.fullName}</td><td>{r.section}</td><td dir="ltr" css={css`text-align:right;`}>{mask(r.phone)}</td>
                    <td><input type="checkbox" aria-label={`موافقة ولي أمر ${r.fullName}`} checked={!!r.guardianConsent} onChange={(e) => consent(r, e.target.checked)} /></td>
                    <td>{r.claimedBy ? <span css={css`color:${color.success};font-weight:600;`}>مفعّل</span> : <span css={css`color:${color.muted};`}>لم يفعّل</span>}</td>
                    <td css={css`white-space:nowrap;`}>{r.claimedBy ? <Button size="sm" variant="ghost" onClick={() => suspend(r)}>إيقاف</Button> : <Button size="sm" variant="ghost" onClick={() => regen(r)}>رمز جديد</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {more && <Button variant="secondary" onClick={() => load(false)}>المزيد</Button>}
      </section>
    </div>
  );
}
