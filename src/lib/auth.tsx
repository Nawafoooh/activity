import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onIdTokenChanged, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "./firebase";
import type { Capability, Role, UserProfile } from "./types";
import { DEFAULT_PERMISSIONS, STAFF, SUPER } from "./roles";
import { usePermissions } from "./settings";

interface AuthState {
  user: User | null;
  role: Role | null;
  suspended: boolean;
  profile: UserProfile | null;
  loading: boolean;
  isMember: boolean;
  isStaff: boolean;
  isSuper: boolean;
  can: (cap: Capability) => boolean;
  refreshClaims: () => Promise<void>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [suspended, setSuspended] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onIdTokenChanged(auth, async (u) => {
    setUser(u);
    if (u) {
      const t = await u.getIdTokenResult();
      setRole((t.claims.role as Role) ?? null);
      setSuspended(t.claims.suspended === true);
    } else { setRole(null); setSuspended(false); setProfile(null); }
    setLoading(false);
  }), []);

  useEffect(() => {
    if (!user || !role) return;
    return onSnapshot(doc(db, "users", user.uid), (s) => setProfile(s.exists() ? (s.data() as UserProfile) : null), () => setProfile(null));
  }, [user, role]);

  const isStaffEl = useMemo(() => !!role && !suspended && STAFF.includes(role), [role, suspended]);
  const perms = usePermissions(isStaffEl);

  const value = useMemo<AuthState>(() => {
    const isMember = !!user && !!role && !suspended;
    const isSuper = isMember && SUPER.includes(role!);
    return {
      user, role, suspended, profile, loading, isMember, isStaff: isStaffEl, isSuper,
      can: (cap) => isSuper || (isStaffEl && ((perms ?? DEFAULT_PERMISSIONS)[role!] ?? []).includes(cap)),
      refreshClaims: async () => {
        if (!auth.currentUser) return;
        await auth.currentUser.getIdToken(true);
      },
      logout: () => signOut(auth),
    };
  }, [user, role, suspended, profile, loading, isStaffEl, perms]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
