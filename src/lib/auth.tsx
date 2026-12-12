import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "./firebase";
import type { Capability, Role, UserProfile } from "./types";
import { DEFAULT_PERMISSIONS, STAFF, SUPER } from "./roles";
import { usePermissions } from "./settings";

interface AuthState {
  user: User | null;
  /** الدور من ملف المستخدم في Firestore — المصدر نفسه الذي تقرؤه قواعد الأمان */
  role: Role | null;
  suspended: boolean;
  profile: UserProfile | null;
  loading: boolean;
  isMember: boolean;
  isStaff: boolean;
  isSuper: boolean;
  can: (cap: Capability) => boolean;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  // uid whose profile snapshot has arrived ("" = signed out). Comparing it with the
  // current user avoids a render where the user is known but the profile is stale.
  const [profileFor, setProfileFor] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); }), []);

  useEffect(() => {
    setProfile(null);
    if (!user) { setProfileFor(""); return; }
    const uid = user.uid;
    return onSnapshot(doc(db, "users", uid),
      (s) => { setProfile(s.exists() ? (s.data() as UserProfile) : null); setProfileFor(uid); },
      () => { setProfile(null); setProfileFor(uid); });
  }, [user]);

  const profileReady = profileFor === (user?.uid ?? "");
  const role = profileReady ? profile?.role ?? null : null;
  const suspended = !!profile && profile.status !== "active";
  const isStaffEl = !!role && !suspended && STAFF.includes(role);
  const perms = usePermissions(isStaffEl);

  const value = useMemo<AuthState>(() => {
    const isMember = !!user && !!role && !suspended;
    const isSuper = isMember && SUPER.includes(role!);
    return {
      user, role, suspended, profile, loading: !authReady || !profileReady, isMember, isStaff: isStaffEl, isSuper,
      can: (cap) => isSuper || (isStaffEl && ((perms ?? DEFAULT_PERMISSIONS)[role!] ?? []).includes(cap)),
      logout: () => signOut(auth),
    };
  }, [user, role, suspended, profile, authReady, profileReady, isStaffEl, perms]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
