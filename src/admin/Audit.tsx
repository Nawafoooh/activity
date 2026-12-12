import { css } from "@emotion/react";
import { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query, startAfter, type DocumentSnapshot, type Timestamp } from "firebase/firestore";
import { db } from "../lib/firebase";
import { errorMessage } from "../lib/api";
import { fmtHijriShort, fmtTime } from "../lib/format";
import { Button, ErrorState, Skeleton } from "../components/ui";
import { AdminTitle, panel, table, scrollX } from "./kit";
import { color } from "../theme/tokens";

interface Log { id: string; actorUid: string | null; action: string; target: string; details: Record<string, unknown>; at: Timestamp }
const ACTION: Record<string, string> = {
  "posts.create": "إنشاء منشور", "posts.update": "تعديل منشور", "posts.delete": "حذف منشور", "comment.approve": "اعتماد تعليق", "comment.reject": "رفض تعليق",
  "comment.remove": "حذف تعليق", "user.suspended": "إيقاف حساب", "user.active": "تفعيل حساب", "user.role": "تغيير دور", "staff.create": "إضافة منسوب",
  "students.import": "استيراد طلاب", "students.regenerate_code": "رمز تسجيل جديد", "student.claim": "تفعيل حساب طالب", "competition.create": "إنشاء مسابقة",
  "competition.update": "تعديل مسابقة", "competition.announce": "إعلان فائزين", "school_settings.update": "تعديل الإعدادات", "school_settings.create": "تعديل الإعدادات",
  "achievements.create": "تكريم", "achievements.delete": "حذف تكريم", "media.private_access": "فتح ملف خاص",
};

export default function Audit() {
  const [items, setItems] = useState<Log[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function load(reset: boolean) {
    try {
      const s = await getDocs(query(collection(db, "audit_logs"), orderBy("at", "desc"), ...(reset || !cursor ? [] : [startAfter(cursor)]), limit(50)));
      const page = s.docs.map((d) => ({ id: d.id, ...d.data() }) as Log);
      setItems((x) => (reset ? page : [...(x ?? []), ...page])); setCursor(s.docs[s.docs.length - 1] ?? null);
      const uids = [...new Set(page.map((l) => l.actorUid).filter(Boolean))] as string[];
      const { doc, getDoc } = await import("firebase/firestore");
      const got = await Promise.all(uids.filter((u) => !names[u]).map((u) => getDoc(doc(db, "users", u)).then((d) => [u, (d.data()?.displayName as string) ?? u.slice(0, 6)] as const).catch(() => [u, u.slice(0, 6)] as const)));
      setNames((n) => ({ ...n, ...Object.fromEntries(got) }));
    } catch (e) { setErr(errorMessage(e)); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(true); }, []);
  return (
    <div css={css`max-width:1000px;`}>
      <AdminTitle title="سجل التدقيق" sub="كل إجراء إداري مسجّل من الخادم ولا يمكن تعديله أو حذفه من الواجهة." />
      {err && <ErrorState message={err} />}
      <section css={panel}>
        {!items ? <Skeleton h={120} /> : (
          <div css={scrollX}>
            <table css={table}>
              <thead><tr><th>الوقت</th><th>المنفذ</th><th>الإجراء</th><th>الهدف</th></tr></thead>
              <tbody>
                {items.map((l) => (
                  <tr key={l.id}>
                    <td css={css`white-space:nowrap;color:${color.muted};`}>{fmtHijriShort(l.at)} {fmtTime(l.at)}</td>
                    <td>{l.actorUid ? names[l.actorUid] ?? "…" : "النظام"}</td>
                    <td>{ACTION[l.action] ?? l.action}{typeof l.details?.title === "string" && l.details.title ? ` — ${l.details.title}` : ""}</td>
                    <td dir="ltr" css={css`font-size:.75rem;color:${color.muted};text-align:right;`}>{l.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cursor && items && items.length >= 50 && <Button variant="secondary" onClick={() => load(false)}>المزيد</Button>}
      </section>
    </div>
  );
}
