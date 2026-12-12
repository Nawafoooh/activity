import { useEffect, useState } from "react";
import imageCompression from "browser-image-compression";
import { Bytes, doc, getDoc, getDocFromCache, setDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Media } from "./types";

/**
 * الصور على الخطة المجانية: تُضغط في المتصفح إلى WebP وتُحفظ بايتات داخل Firestore.
 * - الأصلية ≤1280px وأقل من 900KB (حد الوثيقة 1MB)، والمصغرة ≤480px للبطاقات.
 * - القراءة تخضع لقواعد الصلاحيات: صور "للأعضاء فقط" لا يفتحها الزائر حتى برابط مباشر.
 * - الوثائق لا تتغير أبداً، فتُقرأ من الذاكرة المحلية أولاً ولا تستهلك حصة القراءة اليومية مجدداً.
 */
export const LIMITS = { imageInputMax: 25 * 1024 * 1024, docMax: 900_000 };
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];

const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");

async function compress(file: File | Blob, maxSide: number, maxMB: number) {
  let quality = 0.8;
  for (let i = 0; i < 4; i++) {
    const blob = await imageCompression(file as File, {
      maxWidthOrHeight: maxSide, maxSizeMB: maxMB, fileType: "image/webp", initialQuality: quality, useWebWorker: true,
      // نسخة محلية بدل التحميل من CDN خارجي
      libURL: "/vendor/browser-image-compression.js",
    });
    if (blob.size <= LIMITS.docMax) {
      const bmp = await createImageBitmap(blob);
      const out = { blob, w: bmp.width, h: bmp.height };
      bmp.close();
      return out;
    }
    quality -= 0.15;
  }
  throw new Error("تعذر ضغط الصورة بما يكفي. جرّب صورة أصغر.");
}

export interface Prepared { blob: Blob; small?: Blob; w: number; h: number; previewUrl: string }

export async function prepareImage(file: File): Promise<Prepared> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WebP أو HEIC.");
  if (file.size > LIMITS.imageInputMax) throw new Error("الصورة كبيرة جداً (الحد 25 ميجابايت).");
  const { blob, w, h } = await compress(file, 1280, 0.35);
  const small = Math.max(w, h) > 560 ? (await compress(blob, 480, 0.06)).blob : undefined;
  return { blob, small, w, h, previewUrl: URL.createObjectURL(blob) };
}

async function putDoc(uid: string, blob: Blob, w: number, h: number, visibility: "public" | "members") {
  const id = rid();
  await setDoc(doc(db, "media", id), {
    bin: Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())),
    mime: blob.type || "image/webp", w, h, ownerId: uid, visibility, createdAt: serverTimestamp(),
  });
  return id;
}

export async function uploadPrepared(uid: string, p: Prepared, visibility: "public" | "members"): Promise<Media> {
  const id = await putDoc(uid, p.blob, p.w, p.h, visibility);
  const media: Media = { kind: "image", id, w: p.w, h: p.h };
  if (p.small) media.thumb = await putDoc(uid, p.small, 480, Math.round((480 * p.h) / p.w), visibility);
  return media;
}

/** عند تغيير ظهور منشور تتبعه صوره */
export async function setMediaVisibility(items: Media[], visibility: "public" | "members") {
  const ids = items.flatMap((m) => [m.id, m.thumb]).filter(Boolean) as string[];
  await Promise.all(ids.map((id) => updateDoc(doc(db, "media", id), { visibility }).catch(() => {})));
}

// ---------- العرض ----------
const urls = new Map<string, Promise<string>>();

function load(id: string): Promise<string> {
  let p = urls.get(id);
  if (!p) {
    p = (async () => {
      const ref = doc(db, "media", id);
      const snap = await getDocFromCache(ref).catch(() => getDoc(ref));
      if (!snap.exists()) throw new Error("missing");
      const d = snap.data() as { bin: Bytes; mime: string };
      return URL.createObjectURL(new Blob([d.bin.toUint8Array() as BlobPart], { type: d.mime }));
    })();
    p.catch(() => urls.delete(id));
    urls.set(id, p);
  }
  return p;
}

/** رابط عرض محلي (blob:) لصورة محفوظة؛ لا يوجد رابط تنزيل مباشر خارج المنصة. */
export function useMediaSrc(id?: string | null, enabled = true) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id || !enabled) return;
    let live = true;
    load(id).then((u) => live && setSrc(u)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [id, enabled]);
  return { src, failed };
}

// ---------- يوتيوب ----------
/** يستخرج معرّف المقطع من أي رابط يوتيوب (عادي، Shorts، youtu.be، مضمّن). */
export function parseYouTube(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^(www|m|music)\./, "");
    if (host === "youtu.be") return u.pathname.slice(1, 12) || null;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (u.searchParams.get("v")) return u.searchParams.get("v")!.slice(0, 11);
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
      if (m) return m[2];
    }
  } catch { /* ليس رابطاً */ }
  return null;
}
export const ytPoster = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
/** نطاق youtube-nocookie لا يضع ملفات تعريف قبل التشغيل */
export const ytEmbed = (id: string, opts: { autoplay?: boolean; mute?: boolean; loop?: boolean } = {}) => {
  const q = new URLSearchParams({
    rel: "0", modestbranding: "1", playsinline: "1", enablejsapi: "1", iv_load_policy: "3", hl: "ar",
    ...(opts.autoplay ? { autoplay: "1" } : {}), ...(opts.mute ? { mute: "1" } : {}),
    ...(opts.loop ? { loop: "1", playlist: id } : {}),
  });
  return `https://www.youtube-nocookie.com/embed/${id}?${q}`;
};
