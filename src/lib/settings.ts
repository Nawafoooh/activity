import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import type { Capability } from "./types";

export interface GeneralSettings {
  schoolName: string;
  tagline?: string;
  preModeration: boolean;
  requireGuardianConsent: boolean;
  staffCommentsAutoApprove: boolean;
  protectSensitive: boolean;     // علامة مائية وإخفاء عند فقدان التركيز للمحتوى المحمي
  blurOnHidden: boolean;
}
export const DEFAULT_GENERAL: GeneralSettings = {
  schoolName: "متوسطة المنذر بن عمرو الأنصاري",
  preModeration: true,
  requireGuardianConsent: true,
  staffCommentsAutoApprove: true,
  protectSensitive: true,
  blurOnHidden: true,
};

export function useGeneralSettings() {
  const [s, setS] = useState<GeneralSettings>(DEFAULT_GENERAL);
  useEffect(() => onSnapshot(doc(db, "school_settings/general"), (d) => d.exists() && setS({ ...DEFAULT_GENERAL, ...(d.data() as Partial<GeneralSettings>) }), () => {}), []);
  return s;
}

export function usePermissions(enabled: boolean) {
  const [p, setP] = useState<Record<string, Capability[]> | null>(null);
  useEffect(() => {
    if (!enabled) { setP(null); return; }
    return onSnapshot(doc(db, "school_settings/permissions"), (d) => setP(d.exists() ? (d.data().roles as Record<string, Capability[]>) : null), () => setP(null));
  }, [enabled]);
  return p;
}
