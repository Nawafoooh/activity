import { useEffect } from "react";
import { api } from "./api";
import type { Post } from "./types";

/** يسجل مشاهدة مرة واحدة لكل جلسة؛ والخادم يمنع التكرار لكل مستخدم/يوم. */
export function useRecordView(post: Post | null | undefined) {
  useEffect(() => {
    if (!post || post.status !== "published") return;
    const key = `v:${post.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    const t = setTimeout(() => api.recordView({ postId: post.id }).catch(() => sessionStorage.removeItem(key)), 1500);
    return () => clearTimeout(t);
  }, [post?.id, post?.status]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function recordViewOnce(postId: string) {
  const key = `v:${postId}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");
  api.recordView({ postId }).catch(() => sessionStorage.removeItem(key));
}
