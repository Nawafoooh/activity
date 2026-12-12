import type { Timestamp } from "firebase/firestore";

type TS = Timestamp | Date | null | undefined;
const toDate = (t: TS) => (!t ? null : t instanceof Date ? t : t.toDate());

const hijri = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric" });
const hijriParts = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long" });
const greg = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric" });
const weekday = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { weekday: "long" });
const time = new Intl.DateTimeFormat("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit" });
const num = new Intl.NumberFormat("ar-SA-u-nu-latn", { notation: "compact", maximumFractionDigits: 1 });

export const fmtHijri = (t: TS) => { const d = toDate(t); return d ? hijri.format(d).replace(" هـ", "") + " هـ" : ""; };
export const fmtHijriShort = (t: TS) => { const d = toDate(t); return d ? hijriParts.format(d) : ""; };
export const fmtGreg = (t: TS) => { const d = toDate(t); return d ? greg.format(d) : ""; };
export const fmtWeekday = (t: TS) => { const d = toDate(t); return d ? weekday.format(d) : ""; };
export const fmtTime = (t: TS) => { const d = toDate(t); return d ? time.format(d) : ""; };
export const fmtNum = (n: number | undefined) => num.format(n ?? 0);

export function fmtRelative(t: TS): string {
  const d = toDate(t);
  if (!d) return "الآن";
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "الآن";
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? "قبل دقيقة" : m === 2 ? "قبل دقيقتين" : m <= 10 ? `قبل ${m} دقائق` : `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
  const days = Math.round(h / 24);
  if (days === 1) return "أمس";
  if (days < 7) return days === 2 ? "قبل يومين" : `قبل ${days} أيام`;
  return fmtHijriShort(d);
}

export function fmtCountdown(target: TS): string {
  const d = toDate(target);
  if (!d) return "";
  const s = Math.max(0, Math.round((d.getTime() - Date.now()) / 1000));
  const days = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days} ${days === 1 ? "يوم" : days === 2 ? "يومان" : days <= 10 ? "أيام" : "يوماً"} و${h} س`;
  if (h > 0) return `${h} س و${m} د`;
  return `${m} دقيقة`;
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "صباح الخير" : "مساء الخير";
}

export const readMinutes = (text: string) => Math.max(1, Math.round(text.split(/\s+/).length / 180));
