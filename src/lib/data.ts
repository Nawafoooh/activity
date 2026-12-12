import { useCallback, useEffect, useRef, useState } from "react";
import {
  collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, startAfter, where,
  type DocumentSnapshot, type QueryConstraint,
} from "firebase/firestore";
import { db } from "./firebase";
import { useAuth } from "./auth";
import type { Achievement, Category, Comment, Post, PostType } from "./types";
import { errorMessage } from "./api";

export interface FeedFilter { type?: PostType; types?: PostType[]; featured?: boolean; pageSize?: number }

function feedConstraints(member: boolean, f: FeedFilter): QueryConstraint[] {
  const c: QueryConstraint[] = [where("status", "==", "published")];
  // يجب أن يطابق الاستعلام قواعد الأمان: الزائر يرى العام فقط
  c.push(member ? where("visibility", "in", ["public", "members"]) : where("visibility", "==", "public"));
  if (f.type) c.push(where("type", "==", f.type));
  else if (f.types) c.push(where("type", "in", f.types));
  if (f.featured) c.push(where("featured", "==", true));
  c.push(orderBy("publishAt", "desc"));
  return c;
}

/** تحميل بالمؤشر (cursor-based) — صفحة بعد صفحة، بلا تحميل كل المحتوى دفعة واحدة. */
export function usePostFeed(filter: FeedFilter) {
  const { isMember, loading: authLoading } = useAuth();
  const key = JSON.stringify(filter) + isMember;
  const size = filter.pageSize ?? 10;
  const [items, setItems] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const cursor = useRef<DocumentSnapshot | null>(null);
  const busy = useRef(false);
  const gen = useRef(0);

  const load = useCallback(async (reset: boolean) => {
    if (busy.current && !reset) return;
    busy.current = true;
    const g = reset ? ++gen.current : gen.current;
    setLoading(true); setError(null);
    try {
      const cons = feedConstraints(isMember, filter);
      if (!reset && cursor.current) cons.push(startAfter(cursor.current));
      cons.push(limit(size));
      const snap = await getDocs(query(collection(db, "posts"), ...cons));
      if (g !== gen.current) return;
      cursor.current = snap.docs[snap.docs.length - 1] ?? cursor.current;
      const page = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Post);
      setItems((prev) => (reset ? page : [...prev, ...page.filter((p) => !prev.some((x) => x.id === p.id))]));
      setDone(snap.docs.length < size);
    } catch (e) {
      if (g === gen.current) setError(errorMessage(e));
    } finally {
      if (g === gen.current) { setLoading(false); busy.current = false; }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (authLoading) return;
    cursor.current = null; setDone(false); setItems([]);
    void load(true);
  }, [load, authLoading]);

  return { items, loading: loading || authLoading, error, done, loadMore: () => !done && load(false), reload: () => load(true), setItems };
}

export function usePost(id: string | undefined) {
  const [post, setPost] = useState<Post | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const { loading: authLoading, user } = useAuth();
  useEffect(() => {
    if (!id || authLoading) return;
    setState("loading");
    return onSnapshot(doc(db, "posts", id), (s) => {
      if (s.exists()) { setPost({ id: s.id, ...s.data() } as Post); setState("ok"); }
      else setState("missing");
    }, (e) => setState((e as { code?: string }).code === "permission-denied" ? "missing" : "error"));
  }, [id, authLoading, user]);
  return { post, state };
}

/** تعليقات معتمدة بترتيب زمني + تعليقات المستخدم المعلقة (تظهر له فقط). */
export function useComments(postId: string, enabled: boolean) {
  const { user } = useAuth();
  const [items, setItems] = useState<Comment[]>([]);
  const [mine, setMine] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cursor = useRef<DocumentSnapshot | null>(null);
  const PAGE = 20;

  const load = useCallback(async (reset: boolean) => {
    if (!enabled) return;
    setLoading(true); setError(null);
    try {
      const cons: QueryConstraint[] = [where("postId", "==", postId), where("status", "==", "approved"), orderBy("createdAt", "asc")];
      if (!reset && cursor.current) cons.push(startAfter(cursor.current));
      cons.push(limit(PAGE));
      const snap = await getDocs(query(collection(db, "comments"), ...cons));
      cursor.current = snap.docs[snap.docs.length - 1] ?? cursor.current;
      const page = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Comment);
      setItems((p) => (reset ? page : [...p, ...page]));
      setDone(snap.docs.length < PAGE);
    } catch (e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  }, [postId, enabled]);

  useEffect(() => { cursor.current = null; void load(true); }, [load]);

  useEffect(() => {
    if (!enabled || !user) { setMine([]); return; }
    return onSnapshot(
      query(collection(db, "comments"), where("postId", "==", postId), where("authorId", "==", user.uid), orderBy("createdAt", "asc"), limit(30)),
      (s) => setMine(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Comment)),
      () => setMine([]),
    );
  }, [postId, enabled, user]);

  const approvedIds = new Set(items.map((c) => c.id));
  const merged = [...items, ...mine.filter((c) => !approvedIds.has(c.id) && (c.status === "pending" || c.status === "approved"))];
  return { items: merged, loading, done, error, loadMore: () => load(false), reload: () => load(true) };
}

export function useMyReaction(postId: string) {
  const { user, isMember } = useAuth();
  const [liked, setLiked] = useState(false);
  useEffect(() => {
    if (!user || !isMember) { setLiked(false); return; }
    getDoc(doc(db, "reactions", `${postId}_${user.uid}`)).then((s) => setLiked(s.exists())).catch(() => {});
  }, [postId, user, isMember]);
  return [liked, setLiked] as const;
}

export function useCategories(kind?: Category["kind"]) {
  const [cats, setCats] = useState<Category[]>([]);
  useEffect(() => onSnapshot(collection(db, "categories"), (s) => {
    const all = s.docs.map((d) => ({ id: d.id, ...d.data() }) as Category).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    setCats(kind ? all.filter((c) => c.kind === kind) : all);
  }, () => setCats([])), [kind]);
  return cats;
}

export function useAchievements(max = 30) {
  const { isMember, loading: authLoading } = useAuth();
  const [items, setItems] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    const q = query(collection(db, "achievements"),
      isMember ? where("visibility", "in", ["public", "members"]) : where("visibility", "==", "public"),
      orderBy("createdAt", "desc"), limit(max));
    getDocs(q).then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Achievement)))
      .catch((e) => setError(errorMessage(e))).finally(() => setLoading(false));
  }, [isMember, authLoading, max]);
  return { items, loading, error };
}

/** يستدعي callback عند اقتراب العنصر من الظهور (للتحميل اللانهائي). */
export function useInView<T extends Element>(cb: () => void, rootMargin = "600px") {
  const ref = useRef<T | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && cbRef.current(), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return ref;
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}
