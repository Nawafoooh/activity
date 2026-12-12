import { css } from "@emotion/react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { ShieldCheck } from "lucide-react";
import { auth } from "../lib/firebase";
import { claimStudentAccount, errorMessage, STUDENT_DOMAIN, studentLogin } from "../lib/api";
import { useSeo } from "../lib/seo";
import { Rawshan } from "../components/Rawshan";
import { Button, ErrorState, Field, inputCss } from "../components/ui";
import { color, radius } from "../theme/tokens";

function useSafeNext() {
  const [sp] = useSearchParams();
  const n = sp.get("next") ?? "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export function Login() {
  useSeo({ title: "تسجيل الدخول", noindex: true });
  const [sp] = useSearchParams();
  const [mode, setMode] = useState<"student" | "staff">(sp.get("as") === "staff" ? "staff" : "student");
  return (
    <AuthLayout title="أهلاً فيك من جديد" sub="سجّل دخولك عشان تتفاعل وتشارك زملاءك.">
      <div role="tablist" css={css`display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;background:${color.mist};border-radius:${radius.pill};margin-bottom:22px;`}>
        {(["student", "staff"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            css={css`border:0;border-radius:${radius.pill};padding:10px;font-weight:700;background:${mode === m ? "#fff" : "transparent"};color:${mode === m ? color.ink : color.muted};`}>
            {m === "student" ? "طالب" : "معلم أو إداري"}
          </button>
        ))}
      </div>
      {mode === "student" ? <StudentLogin /> : <StaffLogin />}
    </AuthLayout>
  );
}

export function Register() {
  useSeo({ title: "تفعيل حساب طالب", noindex: true });
  return (
    <AuthLayout title="فعّل حسابك" sub="حسابات الطلاب مرتبطة بسجل المدرسة. تحتاج بطاقة التفعيل اللي استلمتها من رائد النشاط.">
      <ClaimFlow />
      <p css={css`margin-top:18px;font-size:.85rem;color:${color.muted};text-align:center;`}>عندك حساب؟ <Link to="/login" css={css`color:${color.teal};font-weight:700;`}>سجّل دخولك</Link></p>
    </AuthLayout>
  );
}

function AuthLayout({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div css={css`min-height:calc(100dvh - 120px);display:grid;place-items:center;padding:24px 16px;`}>
      <div css={css`width:100%;max-width:420px;`}>
        <div css={css`display:grid;justify-items:center;text-align:center;gap:10px;margin-bottom:24px;`}>
          <div css={css`width:64px;margin-bottom:4px;`}><Rawshan animate={false} /></div>
          <h1 css={css`font-size:1.6rem;`}>{title}</h1>
          <p css={css`color:${color.muted};font-size:.95rem;max-width:38ch;`}>{sub}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** دخول الطالب: اسم الدخول وكلمة المرور اللتان اختارهما عند التفعيل. */
function StudentLogin() {
  const nav = useNavigate();
  const next = useSafeNext();
  const [username, setUsername] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit() {
    setErr(null); setBusy(true);
    try { await studentLogin(username, pw); nav(next, { replace: true }); }
    catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} css={css`display:grid;gap:16px;`}>
      {err && <ErrorState message={err} />}
      <Field id="username" label="اسم الدخول" hint="الاسم المطبوع في بطاقة التفعيل اللي استلمتها من المدرسة.">
        <UsernameInput value={username} onChange={setUsername} />
      </Field>
      <Field id="spw" label="كلمة المرور"><input id="spw" type="password" autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} css={inputCss} /></Field>
      <Button type="submit" size="lg" block loading={busy} disabled={username.length < 6 || !pw}>دخول</Button>
      <p css={css`font-size:.85rem;color:${color.muted};text-align:center;`}>
        أول مرة؟ <Link to="/register" css={css`color:${color.teal};font-weight:700;`}>فعّل حسابك</Link>
        <br />نسيت كلمة المرور؟ راجع رائد النشاط يعطيك بطاقة جديدة.
      </p>
    </form>
  );
}

function UsernameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input id="username" dir="ltr" autoCapitalize="none" autoComplete="username" spellCheck={false} value={value}
      onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12))}
      css={[inputCss, css`letter-spacing:.15em;text-align:center;`]} />
  );
}

/** تفعيل الحساب أول مرة: اسم الدخول + رمز التفعيل من البطاقة + كلمة مرور يختارها الطالب. */
function ClaimFlow() {
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function claim() {
    setErr(null);
    if (pw.length < 8) return setErr("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
    if (pw !== pw2) return setErr("كلمتا المرور غير متطابقتين.");
    setBusy(true);
    try {
      const r = await claimStudentAccount({ username, code, password: pw });
      nav(`/me?welcome=${encodeURIComponent(r.name.split(" ")[0])}`, { replace: true });
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void claim(); }} css={css`display:grid;gap:16px;`}>
      {err && <ErrorState message={err} />}
      <Field id="username" label="اسم الدخول"><UsernameInput value={username} onChange={setUsername} /></Field>
      <Field id="code" label="رمز التفعيل" hint="8 أحرف وأرقام في بطاقة التفعيل. يُستخدم مرة واحدة.">
        <input id="code" dir="ltr" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} css={[inputCss, css`letter-spacing:.2em;text-align:center;`]} />
      </Field>
      <Field id="npw" label="اختر كلمة مرور" hint="8 أحرف على الأقل. لا تشاركها مع أحد.">
        <input id="npw" type="password" autoComplete="new-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} css={inputCss} />
      </Field>
      <Field id="npw2" label="أعد كتابة كلمة المرور">
        <input id="npw2" type="password" autoComplete="new-password" dir="ltr" value={pw2} onChange={(e) => setPw2(e.target.value)} css={inputCss} />
      </Field>
      <p css={css`display:flex;gap:8px;align-items:flex-start;padding:12px 14px;border-radius:${radius.md};background:${color.mist};font-size:.88rem;`}>
        <ShieldCheck size={18} color={color.teal} css={css`flex-shrink:0;margin-top:3px;`} /> اسمك وصفك يُؤخذان من سجل المدرسة تلقائياً. لا نطلب رقم جوالك ولا بريدك.
      </p>
      <Button type="submit" size="lg" block loading={busy} disabled={username.length < 6 || code.length < 6 || !pw}>فعّل حسابي</Button>
      <p css={css`font-size:.78rem;color:${color.muted};text-align:center;`}>بالتفعيل توافق على <Link to="/about#privacy" css={css`text-decoration:underline;`}>سياسة الخصوصية</Link>.</p>
    </form>
  );
}

function StaffLogin() {
  const nav = useNavigate();
  const next = useSafeNext();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  async function submit() {
    setErr(null); setBusy(true);
    try { await signInWithEmailAndPassword(auth, email.trim(), pw); nav(next === "/" ? "/admin" : next, { replace: true }); }
    catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function reset() {
    setErr(null);
    if (!email.includes("@")) return setErr("اكتب بريدك أولاً.");
    if (email.trim().toLowerCase().endsWith(`@${STUDENT_DOMAIN}`)) return setErr("حسابات الطلاب تُستعاد عن طريق رائد النشاط.");
    try { await sendPasswordResetEmail(auth, email.trim()); setInfo("إن كان البريد مسجلاً فسيصلك رابط لتعيين كلمة المرور."); }
    catch { setInfo("إن كان البريد مسجلاً فسيصلك رابط لتعيين كلمة المرور."); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} css={css`display:grid;gap:16px;`}>
      {err && <ErrorState message={err} />}
      {info && <p role="status" css={css`padding:12px;border-radius:${radius.md};background:${color.mist};font-size:.9rem;`}>{info}</p>}
      <Field id="email" label="البريد الإلكتروني"><input id="email" type="email" autoComplete="username" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} css={inputCss} /></Field>
      <Field id="pw" label="كلمة المرور"><input id="pw" type="password" autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} css={inputCss} /></Field>
      <Button type="submit" size="lg" block loading={busy}>دخول</Button>
      <button type="button" onClick={reset} css={css`border:0;background:none;color:${color.teal};font-weight:600;`}>نسيت كلمة المرور؟</button>
      <p css={css`font-size:.8rem;color:${color.muted};text-align:center;`}>حسابات المعلمين والإداريين تُنشأ من إدارة المدرسة فقط.</p>
    </form>
  );
}
