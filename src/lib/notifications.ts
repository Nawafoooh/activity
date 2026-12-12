import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { useAuth } from "./auth";

export function useUnreadCount() {
  const { user, isMember } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user || !isMember) { setN(0); return; }
    return onSnapshot(query(collection(db, `users/${user.uid}/notifications`), where("read", "==", false), limit(20)), (s) => setN(s.size), () => setN(0));
  }, [user, isMember]);
  return n;
}

export interface Notice { id: string; kind: string; title: string; body?: string; link?: string; read: boolean; createdAt: import("firebase/firestore").Timestamp | null }
export function useNotifications() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(query(collection(db, `users/${user.uid}/notifications`), orderBy("createdAt", "desc"), limit(50)),
      (s) => { setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Notice)); setLoading(false); }, () => setLoading(false));
  }, [user]);
  return { items, loading };
}
