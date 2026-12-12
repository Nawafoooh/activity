import { httpsCallable, FunctionsError } from "firebase/functions";
import { functions } from "./firebase";

function call<I, O>(name: string) {
  const fn = httpsCallable<I, O>(functions, name);
  return async (data: I): Promise<O> => (await fn(data)).data;
}

export const api = {
  claimStudentAccount: call<{ code: string; grade: string; section: string }, { ok: boolean; name: string }>("claimStudentAccount"),
  importStudents: call<{ rows: unknown[] }, { results: { row: number; fullName: string; code?: string; error?: string; studentId?: string }[] }>("importStudents"),
  regenerateStudentCode: call<{ studentId: string }, { code: string }>("regenerateStudentCode"),
  createStaffAccount: call<{ email: string; displayName: string; role: string; title?: string }, { uid: string; setPasswordLink: string }>("createStaffAccount"),
  setUserRole: call<{ uid: string; role: string }, { ok: boolean }>("setUserRole"),
  setUserStatus: call<{ uid: string; status: "active" | "suspended"; reason?: string }, { ok: boolean }>("setUserStatus"),
  submitComment: call<{ postId: string; body: string; parentId?: string }, { id: string; status: "pending" | "approved" }>("submitComment"),
  moderateComment: call<{ commentId: string; decision: "approve" | "reject" | "remove" }, { ok: boolean }>("moderateComment"),
  toggleReaction: call<{ postId: string }, { liked: boolean }>("toggleReaction"),
  recordView: call<{ postId: string }, { ok: boolean }>("recordView"),
  reportContent: call<{ targetType: "post" | "comment"; targetId: string; reason: string; note?: string }, { ok: boolean }>("reportContent"),
  saveCompetition: call<Record<string, unknown>, { postId: string }>("saveCompetition"),
  submitCompetitionEntry: call<{ postId: string; answer: string }, { ok: boolean }>("submitCompetitionEntry"),
  announceWinners: call<{ postId: string; mode: "draw" | "manual"; count?: number; uids?: string[] }, { winners: { uid: string; name: string }[] }>("announceWinners"),
  getPrivateMediaUrl: call<{ path: string }, { url: string }>("getPrivateMediaUrl"),
};

/** رسالة خطأ عربية واضحة لأي خطأ من Firebase. */
export function errorMessage(e: unknown): string {
  if (!navigator.onLine) return "أنت غير متصل بالإنترنت. تحقق من الاتصال وحاول مرة ثانية.";
  if (e instanceof FunctionsError || (e && typeof e === "object" && "code" in e)) {
    const err = e as { code: string; message: string };
    const c = err.code.replace(/^(functions|auth|firestore|storage)\//, "");
    // رسائل الدوال عربية أصلاً
    if (err.message && /[؀-ۿ]/.test(err.message)) return err.message;
    const map: Record<string, string> = {
      "permission-denied": "لا تملك صلاحية تنفيذ هذا الإجراء.",
      unauthenticated: "سجّل دخولك أولاً.",
      "not-found": "المحتوى غير موجود أو حُذف.",
      unavailable: "الخدمة غير متاحة حالياً. حاول بعد قليل.",
      "resource-exhausted": "طلبات كثيرة خلال وقت قصير. حاول بعد قليل.",
      "invalid-verification-code": "رمز التحقق غير صحيح.",
      "code-expired": "انتهت صلاحية رمز التحقق. اطلب رمزاً جديداً.",
      "invalid-phone-number": "رقم الجوال غير صحيح.",
      "too-many-requests": "محاولات كثيرة. انتظر قليلاً ثم حاول.",
      "invalid-credential": "البريد أو كلمة المرور غير صحيحة.",
      "wrong-password": "البريد أو كلمة المرور غير صحيحة.",
      "user-not-found": "البريد أو كلمة المرور غير صحيحة.",
      "user-disabled": "هذا الحساب موقوف. راجع إدارة المدرسة.",
      "unauthorized": "لا تملك صلاحية رفع هذا الملف.",
      "quota-exceeded": "تجاوزت الحد المسموح. حاول لاحقاً.",
      "failed-precondition": "تعذر تنفيذ الطلب في الوضع الحالي.",
    };
    return map[c] ?? "حدث خطأ غير متوقع. حاول مرة ثانية.";
  }
  return "حدث خطأ غير متوقع. حاول مرة ثانية.";
}
