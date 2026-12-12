import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { auditedBatch, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CAP_LABEL, DEFAULT_PERMISSIONS, ROLE_LABEL } from "../lib/roles";
import { DEFAULT_GENERAL, type GeneralSettings } from "../lib/settings";
import { Button, Field, inputCss, Skeleton, useToast } from "../components/ui";
import { AdminTitle, panel, table, scrollX, Toggle } from "./kit";
import { color } from "../theme/tokens";
import type { Capability } from "../lib/types";

const EDITABLE_ROLES = ["teacher", "activity_lead"] as const;

export default function SettingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [general, setGeneral] = useState<GeneralSettings | null>(null);
  const [perms, setPerms] = useState<Record<string, Capability[]> | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getDoc(doc(db, "school_settings/general")), getDoc(doc(db, "school_settings/permissions")), getDoc(doc(db, "school_settings/moderation"))])
      .then(([g, p, m]) => {
        setGeneral({ ...DEFAULT_GENERAL, ...(g.data() as Partial<GeneralSettings>) });
        setPerms((p.data()?.roles as Record<string, Capability[]>) ?? DEFAULT_PERMISSIONS);
        setWords(((m.data()?.blockedWords as string[]) ?? []).join("\n"));
      }).catch((e) => toast(errorMessage(e), "error"));
  }, [toast]);

  async function save() {
    setBusy(true);
    try {
      // الكلمات المحظورة تُفحص في قواعد الأمان كتعبير نمطي، فنزيل الرموز الخاصة
      const blockedWords = [...new Set(words.split(/\n|،|,/).map((w) => w.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "")).filter(Boolean))].slice(0, 300);
      const { b, auditRef } = auditedBatch(user!.uid, "settings.update", "school_settings");
      b.set(doc(db, "school_settings/general"), { ...general!, auditRef });
      b.set(doc(db, "school_settings/permissions"), { roles: perms!, auditRef });
      b.set(doc(db, "school_settings/moderation"), { blockedWords, auditRef });
      await b.commit();
      toast("حُفظت الإعدادات.");
    } catch (e) { toast(errorMessage(e), "error"); }
    finally { setBusy(false); }
  }
  if (!general || !perms) return <Skeleton h={300} />;
  const set = <K extends keyof GeneralSettings>(k: K, v: GeneralSettings[K]) => setGeneral({ ...general, [k]: v });
  const toggleCap = (role: string, cap: Capability) => setPerms({ ...perms, [role]: perms[role]?.includes(cap) ? perms[role].filter((c) => c !== cap) : [...(perms[role] ?? []), cap] });

  return (
    <div css={css`max-width:860px;display:grid;gap:18px;`}>
      <AdminTitle title="الإعدادات والصلاحيات" />
      <section css={[panel, css`display:grid;gap:6px;`]}>
        <h2 css={css`font-size:1.05rem;margin-bottom:6px;`}>الحماية والمراجعة</h2>
        <Toggle checked={general.preModeration} onChange={(v) => set("preModeration", v)} label="مراجعة تعليقات الطلاب قبل ظهورها" hint="موصى به بشدة للمرحلة المتوسطة." />
        <Toggle checked={general.requireGuardianConsent} onChange={(v) => set("requireGuardianConsent", v)} label="اشتراط موافقة ولي الأمر لتفعيل حساب الطالب" />
        <Toggle checked={general.staffCommentsAutoApprove} onChange={(v) => set("staffCommentsAutoApprove", v)} label="نشر تعليقات المنسوبين مباشرة" />
        <Toggle checked={general.protectSensitive} onChange={(v) => set("protectSensitive", v)} label="تفعيل حماية المحتوى المحمي" hint="علامة مائية، تعطيل النسخ والقائمة السياقية." />
        <Toggle checked={general.blurOnHidden} onChange={(v) => set("blurOnHidden", v)} label="إخفاء المحتوى المحمي عند مغادرة الصفحة" />
      </section>

      <section css={panel}>
        <h2 css={css`font-size:1.05rem;margin-bottom:4px;`}>الصلاحيات</h2>
        <p css={css`font-size:.85rem;color:${color.muted};margin-bottom:12px;`}>المدير ومدير النظام لهما كل الصلاحيات دائماً. التغييرات تُطبَّق في قواعد الخادم مباشرة.</p>
        <div css={scrollX}>
          <table css={table}>
            <thead><tr><th>الصلاحية</th>{EDITABLE_ROLES.map((r) => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody>
              {(Object.keys(CAP_LABEL) as Capability[]).map((cap) => (
                <tr key={cap}>
                  <td>{CAP_LABEL[cap]}</td>
                  {EDITABLE_ROLES.map((r) => <td key={r}><input type="checkbox" aria-label={`${CAP_LABEL[cap]} — ${ROLE_LABEL[r]}`} checked={perms[r]?.includes(cap) ?? false} onChange={() => toggleCap(r, cap)} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section css={panel}>
        <Field id="words" label="كلمات ممنوعة في التعليقات" hint="كلمة في كل سطر. التعليق الذي يحتويها يُرفض تلقائياً.">
          <textarea id="words" rows={6} value={words} onChange={(e) => setWords(e.target.value)} css={inputCss} />
        </Field>
      </section>
      <Button size="lg" onClick={save} loading={busy}>حفظ الإعدادات</Button>
    </div>
  );
}
