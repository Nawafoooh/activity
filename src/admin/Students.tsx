import { css } from "@emotion/react";
import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query, startAfter, where, type DocumentSnapshot } from "firebase/firestore";
import { Printer, Upload } from "lucide-react";
import { db } from "../lib/firebase";
import { errorMessage, importStudents, reissueStudent, setUserStatus, updateStudent, type ImportResult } from "../lib/api";
import { GRADE_LABEL } from "../lib/roles";
import { Button, Chip, ErrorState, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel, table, scrollX } from "./kit";
import { color, radius } from "../theme/tokens";

interface Row { id: string; fullName: string; username: string; grade: string; section: string; guardianConsent: boolean; claimedBy: string | null; active: boolean }

/** سجل الطلاب المعتمد: استيراد من Excel/CSV، بطاقات تفعيل للطباعة، متابعة التفعيل. لا أرقام جوالات. */
export default function Students() {
  const toast = useToast();
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ImportResult[] | null>(null);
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
      .map(([fullName, g, section, consent]) => ({
        fullName: fullName ?? "", grade: (g ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))),
        section: (section ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))),
        guardianConsent: /^(نعم|yes|1|true)$/i.test(consent ?? ""),
      }));
  }
  async function importRows() {
    setErr(null);
    const parsed = parse(csv);
    if (!parsed.length) return setErr("الصق بيانات الطلاب أولاً.");
    setBusy(true);
    try {
      const all: ImportResult[] = [];
      for (let i = 0; i < parsed.length; i += 500) {
        const r = await importStudents(parsed.slice(i, i + 500));
        all.push(...r.map((x) => ({ ...x, row: x.row + i })));
      }
      setResults(all); setCsv(""); void load(true);
      toast(`عولج ${all.length} طالب.`);
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function reissue(r: Row) {
    const msg = r.claimedBy
      ? `إصدار بطاقة جديدة لـ ${r.fullName}؟ سيتوقف حسابه الحالي ويفعّل حساباً جديداً بالبطاقة الجديدة. أوسمته تبقى له.`
      : `إصدار بطاقة جديدة لـ ${r.fullName}؟ البطاقة القديمة لن تعمل.`;
    if (!confirm(msg)) return;
    try {
      const { username, code } = await reissueStudent(r.id);
      setResults([{ row: 1, fullName: r.fullName, username, code, className: `${r.grade}/${r.section}` }]);
      void load(true);
      toast("صدرت بطاقة جديدة. اطبعها الآن.");
    } catch (e) { toast(errorMessage(e), "error"); }
  }
  async function consent(r: Row, v: boolean) {
    try { await updateStudent(r.id, { guardianConsent: v }); setRows((rs) => rs!.map((x) => (x.id === r.id ? { ...x, guardianConsent: v } : x))); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  async function suspend(r: Row) {
    if (!r.claimedBy || !confirm(`إيقاف حساب ${r.fullName}؟`)) return;
    try { await setUserStatus(r.claimedBy, "suspended", "إيقاف من سجل الطلاب"); toast("أوقف الحساب."); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  const ok = results?.filter((r) => r.code) ?? [];

  return (
    <div css={css`max-width:1000px;display:grid;gap:18px;`}>
      <AdminTitle title="سجل الطلاب" sub="الطالب لا يفعّل حسابه إلا ببطاقة صادرة من هنا." />
      <section css={[panel, css`display:grid;gap:12px;@media print{display:none;}`]}>
        <h2 css={css`font-size:1.05rem;`}>استيراد الطلاب</h2>
        <p css={css`font-size:.88rem;color:${color.muted};`}>انسخ من Excel أو نور الأعمدة بهذا الترتيب: الاسم الكامل، الصف (1 أو 2 أو 3)، الفصل، موافقة ولي الأمر (نعم/لا). صف لكل طالب. لا نحتاج أرقام الجوالات.</p>
        <Field id="csv" label="بيانات الطلاب">
          <textarea id="csv" rows={6} dir="auto" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"محمد أحمد العتيبي\t2\t3\tنعم"} css={[inputCss, css`font-family:ui-monospace,monospace;font-size:.85rem;`]} />
        </Field>
        {err && <ErrorState message={err} />}
        <Button onClick={importRows} loading={busy}><Upload size={17} /> استيراد وإصدار البطاقات</Button>
      </section>

      {results && (
        <section css={[panel, css`@media print{border:0;padding:0;}`]} id="codes">
          <div css={css`display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;@media print{display:none;}`}>
            <h2 css={css`font-size:1.05rem;`}>بطاقات التفعيل</h2>
            <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer size={16} /> طباعة</Button>
          </div>
          <p css={css`font-size:.85rem;color:${color.danger};margin-bottom:12px;@media print{display:none;}`}>رموز التفعيل تظهر مرة واحدة فقط ولا تُحفظ في النظام. اطبعها الآن وسلّم كل طالب بطاقته يداً بيد.</p>
          {results.some((r) => r.error) && (
            <ul css={css`margin:0 0 12px;padding-inline-start:18px;color:${color.danger};font-size:.88rem;@media print{display:none;}`}>
              {results.filter((r) => r.error).map((r) => <li key={r.row}>سطر {r.row}: {r.fullName || "—"} — {r.error}</li>)}
            </ul>
          )}
          <div css={css`display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));@media print{grid-template-columns:1fr 1fr;gap:6mm;}`}>
            {ok.map((r) => (
              <div key={r.row} css={css`border:1.5px dashed ${color.line};border-radius:${radius.md};padding:14px;display:grid;gap:6px;break-inside:avoid;`}>
                <strong>{r.fullName}</strong>
                <span css={css`font-size:.8rem;color:${color.muted};`}>{GRADE_LABEL[r.className!.split("/")[0]]} – فصل {r.className!.split("/")[1]}</span>
                <span css={css`font-size:.85rem;`}>اسم الدخول: <code dir="ltr" css={css`font-weight:700;letter-spacing:.1em;`}>{r.username}</code></span>
                <span css={css`font-size:.85rem;`}>رمز التفعيل: <code dir="ltr" css={css`font-weight:700;letter-spacing:.12em;`}>{r.code}</code></span>
                <span css={css`font-size:.72rem;color:${color.muted};`}>فعّل حسابك من صفحة "فعّل حسابك" في المنصة واختر كلمة مرور خاصة بك.</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section css={[panel, css`@media print{display:none;}`]}>
        <div css={css`display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;`}>{Object.entries(GRADE_LABEL).map(([k, v]) => <Chip key={k} active={grade === k} onClick={() => setGrade(k)}>{v}</Chip>)}</div>
        {!rows ? <Skeleton h={80} /> : !rows.length ? <p css={css`color:${color.muted};`}>لا يوجد طلاب في هذا الصف.</p> : (
          <div css={scrollX}>
            <table css={table}>
              <thead><tr><th>الاسم</th><th>الفصل</th><th>اسم الدخول</th><th>موافقة ولي الأمر</th><th>الحالة</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.fullName}</td><td>{r.section}</td><td dir="ltr" css={css`text-align:right;font-family:ui-monospace,monospace;`}>{r.username}</td>
                    <td><input type="checkbox" aria-label={`موافقة ولي أمر ${r.fullName}`} checked={!!r.guardianConsent} onChange={(e) => consent(r, e.target.checked)} /></td>
                    <td>{r.claimedBy ? <span css={css`color:${color.success};font-weight:600;`}>مفعّل</span> : <span css={css`color:${color.muted};`}>لم يفعّل</span>}</td>
                    <td css={css`white-space:nowrap;display:flex;gap:4px;`}>
                      <Button size="sm" variant="ghost" onClick={() => reissue(r)}>بطاقة جديدة</Button>
                      {r.claimedBy && <Button size="sm" variant="ghost" onClick={() => suspend(r)}>إيقاف</Button>}
                    </td>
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
