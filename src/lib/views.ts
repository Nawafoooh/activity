import { useEffect } from "react";
import { recordView } from "./api";
import { auth } from "./firebase";
import type { Post } from "./types";

/** يسجل مشاهدة العضو مرة واحدة لكل منشور؛ القواعد تمنع التكرار. */
export function useRecordView(post: Post | null | undefined) {
  useEffect(() => {
    if (!post || post.status !== "published") return;
    const t = setTimeout(() => recordViewOnce(post.id), 1500);
    return () => clearTimeout(t);
  }, [post?.id, post?.status]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function recordViewOnce(postId: string) {
  const u = auth.currentUser;
  if (!u) return;
  const key = `v:${u.uid}:${postId}`;
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, "1");
  recordView(postId).catch(() => {});
}
