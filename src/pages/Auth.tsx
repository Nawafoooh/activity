import { css } from "@emotion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { RecaptchaVerifier, signInWithPhoneNumber, signInWithEmailAndPassword, sendPasswordResetEmail, type ConfirmationResult } from "firebase/auth";
import { ShieldCheck } from "lucide-react";
import { auth } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { api, errorMessage } from "../lib/api";
import { useSeo } from "../lib/seo";
import { GRADE_LABEL } from "../lib/roles";
import { Mark } from "../components/Logo";
import { Button, Chip, ErrorState, Field, inputCss } from "../components/ui";
import { color, radius } from "../theme/tokens";

function normalizePhone(raw: string) {
  let p = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s\-()]/g, "");
  if (/^05\d{8}$/.test(p)) p = "+966" + p.slice(1);
  if (/^5\d{8}$/.test(p)) p = "+966" + p;
  return /^\+9665\d{8}$/.test(p) ? p : null;
}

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
      {mode === "student" ? <PhoneFlow /> : <StaffLogin />}
    </AuthLayout>
  );
}

export function Register() {
  useSeo({ title: "تفعيل حساب طالب", noindex: true });
  return (
    <AuthLayout title="فعّل حسابك" sub="حسابات الطلاب مرتبطة بسجل المدرسة. تحتاج رقم الجوال المسجل لدى المدرسة ورمز التسجيل اللي استلمته من رائد النشاط.">
      <PhoneFlow />
      <p css={css`margin-top:18px;font-size:.85rem;color:${color.muted};text-align:center;`}>عندك حساب؟ <Link to="/login" css={css`color:${color.teal};font-weight:700;`}>سجّل دخولك</Link></p>
    </AuthLayout>
  );
}

function AuthLayout({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div css={css`min-height:calc(100dvh - 120px);display:grid;place-items:center;padding:24px 16px;`}>
      <div css={css`width:100%;max-width:420px;`}>
        <div css={css`display:grid;justify-items:center;text-align:center;gap:10px;margin-bottom:24px;`}>
          <Mark size={56} />
          <h1 css={css`font-size:1.6rem;`}>{title}</h1>
          <p css={css`color:${color.muted};font-size:.95rem;max-width:38ch;`}>{sub}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** دخول الطالب: تحقق الجوال برمز SMS، ثم ربط الحساب بسجل الطلاب في أول مرة. */
function PhoneFlow() {
  const nav = useNavigate();
  const next = useSafeNext();
  const { user, role, refreshClaims } = useAuth();
  const [step, setStep] = useState<"phone" | "otp" | "claim">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [code, setCode] = useState("");
  const [grade, setGrade] = useState("");
  const [section, setSection] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const confirm = useRef<ConfirmationResult | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => () => verifier.current?.clear(), []);
  // مسجل بالجوال لكن لم يربط حسابه بعد
  useEffect(() => { if (user?.phoneNumber && !role && step === "phone") setStep("claim"); }, [user, role, step]);

  async function sendOtp() {
    setErr(null);
    const p = normalizePhone(phone);
    if (!p) return setErr("اكتب رقم جوال سعودي صحيح يبدأ بـ 05.");
    setBusy(true);
    try {
      verifier.current ??= new RecaptchaVerifier(auth, "recaptcha", { size: "invisible" });
      confirm.current = await signInWithPhoneNumber(auth, p, verifier.current);
      setStep("otp");
    } catch (e) { setErr(errorMessage(e)); verifier.current?.clear(); verifier.current = null; }
    finally { setBusy(false); }
  }

  async function verifyOtp() {
    setErr(null); setBusy(true);
    try {
      const cred = await confirm.current!.confirm(otp.trim());
      const t = await cred.user.getIdTokenResult();
      if (t.claims.role) nav(next, { replace: true });
      else setStep("claim");
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  async function claim() {
    setErr(null); setBusy(true);
    try {
      const r = await api.claimStudentAccount({ code: code.trim().toUpperCase(), grade, section });
      await refreshClaims();
      nav(`/me?welcome=${encodeURIComponent(r.name.split(" ")[0])}`, { replace: true });
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <div css={css`display:grid;gap:16px;`}>
      <div id="recaptcha" />
      {err && <ErrorState message={err} />}
      {step === "phone" && (
        <form onSubmit={(e) => { e.preventDefault(); void sendOtp(); }} css={css`display:grid;gap:16px;`}>
          <Field id="phone" label="رقم الجوال المسجل في المدرسة" hint="بنرسل لك رمز تحقق برسالة نصية.">
            <input id="phone" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} css={[inputCss, css`text-align:right;`]} />
          </Field>
          <Button type="submit" size="lg" block loading={busy}>أرسل رمز التحقق</Button>
        </form>
      )}
      {step === "otp" && (
        <form onSubmit={(e) => { e.preventDefault(); void verifyOtp(); }} css={css`display:grid;gap:16px;`}>
          <Field id="otp" label="رمز التحقق" hint={`أرسلنا الرمز إلى ${phone}`}>
            <input id="otp" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} css={[inputCss, css`letter-spacing:.4em;text-align:center;font-size:1.3rem;`]} />
          </Field>
          <Button type="submit" size="lg" block loading={busy} disabled={otp.length < 6}>تحقق</Button>
          <button type="button" onClick={() => { setStep("phone"); setOtp(""); }} css={css`border:0;background:none;color:${color.teal};font-weight:600;`}>تغيير الرقم</button>
        </form>
      )}
      {step === "claim" && (
        <form onSubmit={(e) => { e.preventDefault(); void claim(); }} css={css`display:grid;gap:16px;`}>
          <p css={css`display:flex;gap:8px;align-items:flex-start;padding:12px 14px;border-radius:${radius.md};background:${color.mist};font-size:.9rem;`}>
            <ShieldCheck size={18} color={color.teal} css={css`flex-shrink:0;margin-top:3px;`} /> تحققنا من جوالك. باقي خطوة: اربط حسابك بسجلك في المدرسة.
          </p>
          <Field id="code" label="رمز التسجيل" hint="رمز من 8 أحرف وأرقام تستلمه من رائد النشاط أو إدارة المدرسة.">
            <input id="code" dir="ltr" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} css={[inputCss, css`letter-spacing:.2em;text-align:center;`]} />
          </Field>
          <div css={css`display:grid;gap:8px;`}>
            <span css={css`font-weight:600;font-size:.92rem;`}>الصف</span>
            <div css={css`display:flex;gap:8px;flex-wrap:wrap;`}>{Object.entries(GRADE_LABEL).map(([k, v]) => <Chip key={k} active={grade === k} onClick={() => setGrade(k)}>{v}</Chip>)}</div>
          </div>
          <Field id="section" label="الفصل">
            <select id="section" value={section} onChange={(e) => setSection(e.target.value)} css={inputCss}>
              <option value="">اختر الفصل</option>
              {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((s) => <option key={s} value={s}>فصل {s}</option>)}
            </select>
          </Field>
          <Button type="submit" size="lg" block loading={busy} disabled={code.length < 6 || !grade || !section}>فعّل حسابي</Button>
          <button type="button" onClick={() => auth.signOut().then(() => setStep("phone"))} css={css`border:0;background:none;color:${color.muted};font-size:.85rem;`}>إلغاء</button>
        </form>
      )}
      <p css={css`font-size:.78rem;color:${color.muted};text-align:center;`}>بالدخول توافق على <Link to="/about#privacy" css={css`text-decoration:underline;`}>سياسة الخصوصية</Link>. رقم جوالك لا يظهر لأي طالب.</p>
    </div>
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
