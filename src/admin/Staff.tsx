import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../lib/auth";
import { api, errorMessage } from "../lib/api";
import { ROLE_LABEL } from "../lib/roles";
import { Button, ErrorState, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel, table, scrollX } from "./kit";
import { color } from "../theme/tokens";
import type { Role, UserProfile } from "../lib/types";

export default function Staff() {
  const { role: myRole, user } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("teacher");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [list, setList] = useState<(UserProfile & { uid: string })[] | null>(null);
  const roles: Role[] = myRole === "sysadmin" ? ["teacher", "activity_lead", "principal", "sysadmin"] : ["teacher", "activity_lead", "principal"];

  const load = () => getDocs(query(collection(db, "users"), where("role", "in", ["teacher", "activity_lead", "principal", "sysadmin"]), limit(200)))
    .then((s) => setList(s.docs.map((d) => ({ uid: d.id, ...(d.data() as UserProfile) })).sort((a, b) => a.displayName.localeCompare(b.displayName, "ar")))).catch(() => setList([]));
  useEffect(() => { void load(); }, []);

  async function create() {
    setErr(null); setBusy(true);
    try {
      const r = await api.createStaffAccount({ email, displayName: name, role, title });
      setLink(r.setPasswordLink); setEmail(""); setName(""); setTitle(""); void load();
      toast("أُنشئ الحساب.");
    } catch (e) { setErr(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function changeRole(uid: string, r: Role) {
    try { await api.setUserRole({ uid, role: r }); toast("تغيّر الدور. سيحتاج المستخدم لتسجيل الدخول مجدداً."); void load(); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  async function toggle(u: UserProfile & { uid: string }) {
    const next = u.status === "suspended" ? "active" : "suspended";
    if (!confirm(next === "suspended" ? `إيقاف حساب ${u.displayName}؟` : `إعادة تفعيل ${u.displayName}؟`)) return;
    try { await api.setUserStatus({ uid: u.uid, status: next }); toast(next === "suspended" ? "أوقف الحساب." : "فُعّل الحساب."); void load(); }
    catch (e) { toast(errorMessage(e), "error"); }
  }

  return (
    <div css={css`max-width:900px;display:grid;gap:18px;`}>
      <AdminTitle title="المنسوبون" sub="حسابات المعلمين والإداريين. الصلاحيات التفصيلية لكل دور في الإعدادات." />
      <section css={[panel, css`display:grid;gap:12px;`]}>
        <h2 css={css`font-size:1.05rem;`}>إضافة منسوب</h2>
        <div css={css`display:grid;gap:12px;@media(min-width:720px){grid-template-columns:1fr 1fr;}`}>
          <Field id="sname" label="الاسم"><input id="sname" value={name} onChange={(e) => setName(e.target.value)} css={inputCss} /></Field>
          <Field id="semail" label="البريد الإلكتروني"><input id="semail" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} css={inputCss} /></Field>
          <Field id="stitle" label="الصفة الظاهرة" hint="مثال: معلم اللغة العربية"><input id="stitle" value={title} onChange={(e) => setTitle(e.target.value)} css={inputCss} /></Field>
          <Field id="srole" label="الدور">
            <select id="srole" value={role} onChange={(e) => setRole(e.target.value as Role)} css={inputCss}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
          </Field>
        </div>
        {err && <ErrorState message={err} />}
        <Button onClick={create} loading={busy} disabled={!email || name.length < 3}>إنشاء الحساب</Button>
        {link && (
          <div css={css`padding:12px;border-radius:12px;background:${color.mist};display:grid;gap:8px;`}>
            <p css={css`font-weight:600;`}>أرسل هذا الرابط للمنسوب ليعيّن كلمة المرور بنفسه:</p>
            <code dir="ltr" css={css`font-size:.75rem;word-break:break-all;`}>{link}</code>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(link).then(() => toast("نُسخ الرابط."))}>نسخ الرابط</Button>
          </div>
        )}
      </section>
      <section css={panel}>
        {!list ? <Skeleton h={80} /> : (
          <div css={scrollX}>
            <table css={table}>
              <thead><tr><th>الاسم</th><th>الصفة</th><th>الدور</th><th>الحالة</th><th /></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.uid}>
                    <td>{u.displayName}</td><td>{u.title ?? "—"}</td>
                    <td>
                      {u.uid === user?.uid || (u.role === "sysadmin" && myRole !== "sysadmin") ? ROLE_LABEL[u.role] : (
                        <select aria-label={`دور ${u.displayName}`} value={u.role} onChange={(e) => changeRole(u.uid, e.target.value as Role)} css={[inputCss, css`min-height:36px;padding:4px 8px;`]}>
                          {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                      )}
                    </td>
                    <td>{u.status === "suspended" ? <span css={css`color:${color.danger};`}>موقوف</span> : "فعّال"}</td>
                    <td>{u.uid !== user?.uid && <Button size="sm" variant="ghost" onClick={() => toggle(u)}>{u.status === "suspended" ? "تفعيل" : "إيقاف"}</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
