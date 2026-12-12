import { css } from "@emotion/react";
import { Link } from "react-router-dom";
import { Page } from "../components/Shell";
import { EmptyState } from "../components/ui";
import { color } from "../theme/tokens";
export default function NotFound() {
  return <Page><EmptyState title="الصفحة غير موجودة" body="ربما تغيّر الرابط أو حُذف المحتوى." action={<Link to="/" css={css`color:${color.teal};font-weight:700;`}>الرئيسية</Link>} /></Page>;
}
