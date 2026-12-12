import { css } from "@emotion/react";
import { useState } from "react";
import { addDoc, collection, deleteDoc, doc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useCategories } from "../lib/data";
import { errorMessage } from "../lib/api";
import { Button, inputCss, useToast } from "../components/ui";
import { AdminTitle, panel } from "./kit";
import { color } from "../theme/tokens";
import type { Category } from "../lib/types";

const KIND: Record<Category["kind"], string> = { post: "منشورات", gallery: "المعرض", article: "المجلة", competition: "المسابقات" };

export default function Categories() {
  const cats = useCategories();
  const toast = useToast();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Category["kind"]>("gallery");
  async function add() {
    try { await addDoc(collection(db, "categories"), { name: name.trim(), kind, order: cats.length }); setName(""); }
    catch (e) { toast(errorMessage(e), "error"); }
  }
  async function remove(c: Category) {
    if (!confirm(`حذف تصنيف "${c.name}"؟ المنشورات المرتبطة به تبقى بدون تصنيف.`)) return;
    try { await deleteDoc(doc(db, "categories", c.id)); } catch (e) { toast(errorMessage(e), "error"); }
  }
  return (
    <div css={css`max-width:640px;display:grid;gap:18px;`}>
      <AdminTitle title="التصنيفات" sub="مثال للمعرض: الأنشطة، المناسبات، الرحلات، البرامج، المشاريع، الإنجازات." />
      <div css={[panel, css`display:flex;gap:8px;flex-wrap:wrap;`]}>
        <input aria-label="اسم التصنيف" placeholder="اسم التصنيف" value={name} onChange={(e) => setName(e.target.value)} css={[inputCss, css`flex:2;min-width:160px;`]} />
        <select aria-label="القسم" value={kind} onChange={(e) => setKind(e.target.value as Category["kind"])} css={[inputCss, css`flex:1;min-width:120px;`]}>
          {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Button onClick={add} disabled={name.trim().length < 2}>إضافة</Button>
      </div>
      <ul css={[panel, css`list-style:none;margin:0;display:grid;gap:0;`]}>
        {cats.length === 0 && <li css={css`color:${color.muted};`}>لا توجد تصنيفات.</li>}
        {cats.map((c) => (
          <li key={c.id} css={css`display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid ${color.line};&:last-child{border:0;}`}>
            <span><b>{c.name}</b> <span css={css`color:${color.muted};font-size:.85rem;`}>· {KIND[c.kind]}</span></span>
            <Button size="sm" variant="ghost" onClick={() => remove(c)}>حذف</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
