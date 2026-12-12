import imageCompression from "browser-image-compression";
import { getStorage, connectStorageEmulator, ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { app, isEmulator } from "./firebase";

// Storage يُحمَّل مع أدوات الرفع فقط (لوحة الإدارة) وليس في الحزمة الأولى
const storage = getStorage(app);
if (isEmulator) connectStorageEmulator(storage, "127.0.0.1", 9199);
import type { Media } from "./types";

export const LIMITS = {
  imageInputMax: 25 * 1024 * 1024,
  imageOutputMax: 3 * 1024 * 1024,
  videoMax: 60 * 1024 * 1024,
  videoMaxSeconds: 120,
};
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

const rid = () => crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), "");

/** ضغط الصورة إلى WebP بحد أقصى 1920px — يقلل الحجم عادة بنسبة 70–90%. */
export async function compressImage(file: File, maxSide = 1920): Promise<{ blob: Blob; w: number; h: number }> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WebP أو HEIC.");
  if (file.size > LIMITS.imageInputMax) throw new Error("الصورة كبيرة جداً (الحد 25 ميجابايت).");
  const blob = await imageCompression(file, {
    maxWidthOrHeight: maxSide, maxSizeMB: 0.6, fileType: "image/webp", initialQuality: 0.82, useWebWorker: true,
    // نسخة محلية بدل التحميل من CDN خارجي
    libURL: "/vendor/browser-image-compression.js",
  });
  const bmp = await createImageBitmap(blob);
  const out = { blob, w: bmp.width, h: bmp.height };
  bmp.close();
  if (blob.size > LIMITS.imageOutputMax) throw new Error("تعذر ضغط الصورة بما يكفي.");
  return out;
}

function loadVideoMeta(file: File): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true; v.playsInline = true;
    v.src = URL.createObjectURL(file);
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error("تعذر قراءة ملف الفيديو."));
  });
}

/** يلتقط إطاراً من الفيديو كصورة غلاف WebP خفيفة حتى لا يُحمّل الفيديو قبل التشغيل. */
async function posterFrom(v: HTMLVideoElement): Promise<Blob> {
  await new Promise<void>((res) => { v.currentTime = Math.min(1, v.duration / 3); v.onseeked = () => res(); });
  const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("poster"))), "image/webp", 0.75));
}

/**
 * ضغط الفيديو داخل المتصفح بإعادة ترميزه إلى 720p (~1.6 ميجابت/ث) عبر MediaRecorder.
 * يستغرق وقتاً يساوي مدة المقطع تقريباً. إن لم يدعم المتصفح ذلك يُرفع الأصل ضمن الحد المسموح.
 */
async function transcode(v: HTMLVideoElement, onProgress?: (p: number) => void): Promise<Blob | null> {
  const mime = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
  if (!mime || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round((v.videoWidth * scale) / 2) * 2; c.height = Math.round((v.videoHeight * scale) / 2) * 2;
  const ctx = c.getContext("2d")!;
  const stream = c.captureStream(30);
  try {
    const ac = new AudioContext();
    const src = ac.createMediaElementSource(v);
    const dest = ac.createMediaStreamDestination();
    src.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch { /* بدون صوت إن تعذر */ }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_600_000, audioBitsPerSecond: 96_000 });
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  v.muted = false; v.volume = 0.0001; v.currentTime = 0;
  await new Promise((r) => (v.onseeked = r));
  let raf = 0;
  const draw = () => { ctx.drawImage(v, 0, 0, c.width, c.height); onProgress?.(v.currentTime / v.duration); raf = requestAnimationFrame(draw); };
  rec.start(1000);
  await v.play();
  draw();
  await new Promise((r) => (v.onended = r));
  cancelAnimationFrame(raf);
  rec.stop();
  await new Promise((r) => (rec.onstop = r));
  return new Blob(chunks, { type: mime.split(";")[0] });
}

export interface Prepared { kind: "image" | "video"; blob: Blob; small?: Blob; poster?: Blob; w: number; h: number; duration?: number; previewUrl: string }

export async function prepareMedia(file: File, opts: { compressVideo?: boolean; onProgress?: (p: number) => void } = {}): Promise<Prepared> {
  if (file.type.startsWith("image/")) {
    const { blob, w, h } = await compressImage(file);
    // نسخة مصغرة للجوال توفر 60–75% من البيانات
    const small = Math.max(w, h) > 900 ? (await compressImage(file, 720)).blob : undefined;
    return { kind: "image", blob, small, w, h, previewUrl: URL.createObjectURL(blob) };
  }
  if (!VIDEO_TYPES.includes(file.type)) throw new Error("نوع الفيديو غير مدعوم. استخدم MP4 أو MOV.");
  const v = await loadVideoMeta(file);
  if (v.duration > LIMITS.videoMaxSeconds) throw new Error("المقطع أطول من دقيقتين. قصّه ثم ارفعه.");
  const poster = await posterFrom(v);
  let blob: Blob = file;
  const needs = file.size > 12 * 1024 * 1024 || Math.max(v.videoWidth, v.videoHeight) > 1280 || file.type === "video/quicktime";
  if (opts.compressVideo !== false && needs) {
    const out = await transcode(v, opts.onProgress).catch(() => null);
    if (out && out.size > 0 && out.size < file.size) blob = out;
  }
  if (blob.size > LIMITS.videoMax) throw new Error("الفيديو أكبر من 60 ميجابايت حتى بعد الضغط. صدّره بدقة 720p ثم ارفعه.");
  if (blob === file && file.type === "video/quicktime") throw new Error("تعذر تحويل ملف MOV في هذا المتصفح. صدّره بصيغة MP4.");
  const w = v.videoWidth, h = v.videoHeight, duration = Math.round(v.duration);
  URL.revokeObjectURL(v.src);
  return { kind: "video", blob, poster, w, h, duration, previewUrl: URL.createObjectURL(poster) };
}

function put(path: string, blob: Blob, onProgress?: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), blob, { contentType: blob.type, cacheControl: "public, max-age=31536000, immutable" });
    task.on("state_changed", (s) => onProgress?.(s.bytesTransferred / s.totalBytes), reject, async () => resolve(await getDownloadURL(task.snapshot.ref)));
  });
}

export async function uploadPrepared(uid: string, p: Prepared, onProgress?: (p: number) => void): Promise<Media> {
  const id = rid();
  const ext = p.blob.type === "image/webp" ? "webp" : p.blob.type.includes("mp4") ? "mp4" : "webm";
  const url = await put(`media/${uid}/${id}.${ext}`, p.blob, onProgress);
  const media: Media = { kind: p.kind, url, path: `media/${uid}/${id}.${ext}`, w: p.w, h: p.h };
  if (p.small) media.thumb = await put(`media/${uid}/${id}_720.webp`, p.small);
  if (p.poster) media.poster = await put(`media/${uid}/${id}_poster.webp`, p.poster);
  if (p.duration) media.duration = p.duration;
  return media;
}
