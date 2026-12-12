import { css } from "@emotion/react";
import { useRouteError } from "react-router-dom";
import { Button } from "./ui";
import { Mark } from "./Logo";

export function RouteError() {
  const err = useRouteError() as Error | undefined;
  // فشل تحميل جزء من التطبيق بعد تحديث الإصدار — إعادة التحميل تحل المشكلة
  const chunk = err?.message?.includes("dynamically imported module") || err?.name === "ChunkLoadError";
  return (
    <div css={css`min-height:100dvh;display:grid;place-items:center;padding:24px;text-align:center;`}>
      <div css={css`display:grid;justify-items:center;gap:12px;max-width:360px;`}>
        <Mark size={52} />
        <h1 css={css`font-size:1.3rem;`}>{chunk ? "توفر تحديث جديد للمنصة" : "تعذر عرض الصفحة"}</h1>
        <p css={css`color:#647A77;`}>{chunk ? "أعد تحميل الصفحة لاستخدام الإصدار الأحدث." : navigator.onLine ? "حدث خطأ غير متوقع. أعد المحاولة." : "أنت غير متصل بالإنترنت."}</p>
        <Button onClick={() => location.reload()}>إعادة التحميل</Button>
      </div>
    </div>
  );
}
