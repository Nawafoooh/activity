import { useEffect } from "react";

const SITE = "المنذر – المجتمع الرقمي";
function setMeta(attr: "name" | "property", key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.content = value;
}
/** عنوان ووصف الصفحة وOpen Graph للعميل. معاينة الروابط في التطبيقات تتم عبر دالة share. */
export function useSeo({ title, description, image, noindex }: { title?: string; description?: string; image?: string; noindex?: boolean }) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : SITE;
    if (description) { setMeta("name", "description", description); setMeta("property", "og:description", description); }
    setMeta("property", "og:title", title ?? SITE);
    if (image) setMeta("property", "og:image", image);
    setMeta("name", "robots", noindex ? "noindex" : "index,follow");
  }, [title, description, image, noindex]);
}
