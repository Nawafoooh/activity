import { css } from "@emotion/react";
import { lazy, Suspense } from "react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { LayoutDashboard, PenSquare, FileStack, ShieldCheck, Trophy, Award, GraduationCap, Users, Tags, Settings, ScrollText, ArrowRight } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useSeo } from "../lib/seo";
import { Wordmark } from "../components/Logo";
import { PageFallback } from "../components/Shell";
import { color, radius } from "../theme/tokens";
import type { Capability } from "../lib/types";

const Dashboard = lazy(() => import("./Dashboard"));
const Composer = lazy(() => import("./Composer"));
const ContentList = lazy(() => import("./ContentList"));
const Moderation = lazy(() => import("./Moderation"));
const CompetitionsAdmin = lazy(() => import("./CompetitionsAdmin"));
const ExcellenceAdmin = lazy(() => import("./ExcellenceAdmin"));
const Students = lazy(() => import("./Students"));
const Staff = lazy(() => import("./Staff"));
const Categories = lazy(() => import("./Categories"));
const SettingsPage = lazy(() => import("./SettingsPage"));
const Audit = lazy(() => import("./Audit"));

type Item = { to: string; label: string; icon: typeof LayoutDashboard; cap?: Capability; superOnly?: boolean; end?: boolean };
const NAV: Item[] = [
  { to: "/admin", label: "نظرة عامة", icon: LayoutDashboard, end: true },
  { to: "/admin/new", label: "منشور جديد", icon: PenSquare, cap: "post.create" },
  { to: "/admin/content", label: "المحتوى", icon: FileStack, cap: "post.create" },
  { to: "/admin/moderation", label: "المراجعة", icon: ShieldCheck, cap: "comment.moderate" },
  { to: "/admin/competitions", label: "المسابقات", icon: Trophy, cap: "competition.manage" },
  { to: "/admin/excellence", label: "لوحة التميز", icon: Award, cap: "achievements.manage" },
  { to: "/admin/students", label: "الطلاب", icon: GraduationCap, cap: "users.manage" },
  { to: "/admin/staff", label: "المنسوبون", icon: Users, superOnly: true },
  { to: "/admin/categories", label: "التصنيفات", icon: Tags, cap: "categories.manage" },
  { to: "/admin/settings", label: "الإعدادات والصلاحيات", icon: Settings, superOnly: true },
  { to: "/admin/audit", label: "سجل التدقيق", icon: ScrollText, superOnly: true },
];

export default function AdminApp() {
  useSeo({ title: "لوحة الإدارة", noindex: true });
  const { loading, isStaff, isSuper, can, user } = useAuth();
  if (loading) return <PageFallback />;
  if (!user) return <Navigate to="/login?as=staff&next=/admin" replace />;
  if (!isStaff) return <Navigate to="/" replace />;
  const allowed = (i: Item) => (i.superOnly ? isSuper : i.cap ? can(i.cap) : true);
  const items = NAV.filter(allowed);
  const guard = (cap: Capability | "super", el: React.ReactNode) => ((cap === "super" ? isSuper : can(cap)) ? el : <Navigate to="/admin" replace />);

  return (
    <div css={css`min-height:100dvh;background:${color.paper};@media(min-width:1040px){display:grid;grid-template-columns:240px minmax(0,1fr);}`}>
      <aside css={css`background:#fff;border-bottom:1px solid ${color.line};@media(min-width:1040px){position:sticky;top:0;height:100dvh;border-bottom:0;border-inline-end:1px solid ${color.line};padding:20px 14px;display:flex;flex-direction:column;gap:20px;}`}>
        <div css={css`display:flex;align-items:center;justify-content:space-between;padding:10px 14px;@media(min-width:1040px){padding:0 4px;}`}>
          <Link to="/admin"><Wordmark compact /></Link>
          <Link to="/" css={css`display:inline-flex;gap:4px;align-items:center;font-size:.85rem;color:${color.muted};font-weight:600;`}><ArrowRight size={15} /> المنصة</Link>
        </div>
        <nav aria-label="أقسام الإدارة" css={css`
          display:flex;gap:4px;overflow-x:auto;padding:0 10px 10px;scrollbar-width:none;
          @media(min-width:1040px){display:grid;padding:0;overflow:visible;}
        `}>
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} css={css`
              display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:${radius.md};font-weight:600;font-size:.9rem;color:${color.inkSoft};white-space:nowrap;
              &:hover{background:${color.paper};} &.active{background:${color.mist};color:${color.tealDeep};}
            `}><i.icon size={18} aria-hidden /> {i.label}</NavLink>
          ))}
        </nav>
      </aside>
      <main css={css`min-width:0;padding:18px 14px 60px;@media(min-width:720px){padding:28px 28px 60px;}`}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="new" element={guard("post.create", <Composer />)} />
            <Route path="edit/:id" element={guard("post.create", <Composer />)} />
            <Route path="content" element={guard("post.create", <ContentList />)} />
            <Route path="moderation" element={guard("comment.moderate", <Moderation />)} />
            <Route path="competitions/*" element={guard("competition.manage", <CompetitionsAdmin />)} />
            <Route path="excellence" element={guard("achievements.manage", <ExcellenceAdmin />)} />
            <Route path="students" element={guard("users.manage", <Students />)} />
            <Route path="staff" element={guard("super", <Staff />)} />
            <Route path="categories" element={guard("categories.manage", <Categories />)} />
            <Route path="settings" element={guard("super", <SettingsPage />)} />
            <Route path="audit" element={guard("super", <Audit />)} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
