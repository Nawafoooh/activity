import { css } from "@emotion/react";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Home, Newspaper, PlaySquare, BookOpen, LayoutGrid, MessagesSquare, Trophy, Images, Award, Info, Bell, LogIn, Settings2, WifiOff } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useOnline } from "../lib/data";
import { Wordmark } from "./Logo";
import { Avatar } from "./Avatar";
import { Sheet, Skeleton } from "./ui";
import { color, radius } from "../theme/tokens";
import { useUnreadCount } from "../lib/notifications";
import { isEmulator } from "../lib/firebase";

const PRIMARY = [
  { to: "/", label: "الرئيسية", icon: Home, end: true },
  { to: "/feed", label: "الموجز", icon: Newspaper },
  { to: "/shorts", label: "قصير", icon: PlaySquare },
  { to: "/magazine", label: "المجلة", icon: BookOpen },
];
const SECONDARY: { to: string; label: string; icon: typeof Home; end?: boolean }[] = [
  { to: "/discussions", label: "الحوارات", icon: MessagesSquare },
  { to: "/competitions", label: "المسابقات", icon: Trophy },
  { to: "/gallery", label: "المعرض", icon: Images },
  { to: "/excellence", label: "لوحة التميز", icon: Award },
  { to: "/about", label: "عن المنصة", icon: Info },
];

export function Shell() {
  const { pathname } = useLocation();
  const immersive = pathname.startsWith("/shorts");
  const [more, setMore] = useState(false);
  const online = useOnline();
  const { isMember } = useAuth();
  useEffect(() => { setMore(false); if (!location.hash) window.scrollTo(0, 0); }, [pathname]);
  // نشر ما حان موعده من المنشورات المجدولة (لا خادم على الخطة المجانية)
  useEffect(() => { if (isMember) void import("../lib/api").then((m) => m.publishDueScheduled()).catch(() => {}); }, [isMember]);

  return (
    <div css={css`min-height:100dvh;@media(min-width:1040px){display:grid;grid-template-columns:248px minmax(0,1fr);}`}>
      <a href="#main" className="sr-only" css={css`&:focus{position:fixed;top:8px;right:8px;width:auto;height:auto;clip:auto;z-index:300;background:#fff;padding:8px 14px;border-radius:8px;}`}>تخطي إلى المحتوى</a>
      <SideNav />
      <div css={css`min-width:0;`}>
        {isEmulator && !immersive && (
          <div role="note" css={css`background:${color.dateWash};color:${color.date};font-size:.75rem;font-weight:600;text-align:center;padding:4px 8px;`}>بيئة تطوير محلية — كل المحتوى والحسابات تجريبية</div>
        )}
        {!immersive && <TopBar />}
        {!online && (
          <div role="status" css={css`display:flex;gap:8px;align-items:center;justify-content:center;padding:8px;background:${color.ink};color:#fff;font-size:.85rem;position:sticky;top:${immersive ? 0 : 56}px;z-index:40;@media(min-width:1040px){top:0;}`}>
            <WifiOff size={15} /> أنت غير متصل — نعرض لك آخر محتوى محفوظ
          </div>
        )}
        <main id="main" css={css`padding-bottom:${immersive ? 0 : "calc(var(--nav-h) + 24px + var(--safe-bottom))"};@media(min-width:1040px){padding-bottom:48px;}`}>
          <Suspense fallback={<PageFallback />}><Outlet /></Suspense>
        </main>
      </div>
      <BottomNav onMore={() => setMore(true)} dark={immersive} />
      <Sheet open={more} onClose={() => setMore(false)} title="المزيد">
        <nav aria-label="أقسام إضافية" css={css`display:grid;grid-template-columns:1fr 1fr;gap:10px;`}>
          {SECONDARY.map((i) => (
            <Link key={i.to} to={i.to} css={css`display:grid;gap:8px;padding:16px;border-radius:${radius.md};background:${color.paper};border:1px solid ${color.line};font-weight:600;`}>
              <i.icon size={22} color={color.teal} aria-hidden /> {i.label}
            </Link>
          ))}
        </nav>
      </Sheet>
    </div>
  );
}

export function PageFallback() {
  return <div css={css`max-width:680px;margin:24px auto;padding:0 16px;display:grid;gap:14px;`}><Skeleton h={28} w="40%" /><Skeleton h={220} r={radius.lg} /><Skeleton h={220} r={radius.lg} /></div>;
}

function AccountButton() {
  const { user, isMember, profile, role, isStaff } = useAuth();
  const unread = useUnreadCount();
  if (!user || !isMember) {
    return (
      <Link to="/login" css={css`display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:${radius.pill};background:${color.teal};color:#fff;font-weight:600;font-size:.88rem;`}>
        <LogIn size={16} aria-hidden /> دخول
      </Link>
    );
  }
  return (
    <div css={css`display:flex;align-items:center;gap:4px;`}>
      {isStaff && <Link to="/admin" aria-label="لوحة الإدارة" css={iconLink}><Settings2 size={20} /></Link>}
      <Link to="/me/notifications" aria-label={`الإشعارات${unread ? ` (${unread} غير مقروءة)` : ""}`} css={[iconLink, css`position:relative;`]}>
        <Bell size={20} />
        {unread > 0 && <span css={css`position:absolute;top:6px;inset-inline-end:6px;min-width:16px;height:16px;padding:0 4px;border-radius:99px;background:#D2483A;color:#fff;font-size:.65rem;font-weight:700;display:grid;place-items:center;`}>{unread > 9 ? "9+" : unread}</span>}
      </Link>
      <Link to="/me" aria-label="ملفي" css={css`display:inline-grid;padding:2px;border-radius:50%;`}><Avatar avatar={profile?.avatar} name={profile?.displayName} role={role ?? undefined} size={34} /></Link>
    </div>
  );
}
const iconLink = css`display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;color:${color.inkSoft};&:hover{background:${color.mist};color:${color.teal};}`;

function TopBar() {
  return (
    <header css={css`
      position:sticky;top:0;z-index:50;height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;
      background:rgba(246,249,248,.88);backdrop-filter:saturate(1.4) blur(14px);-webkit-backdrop-filter:saturate(1.4) blur(14px);
      border-bottom:1px solid rgba(221,231,228,.7);
      @media(min-width:1040px){display:none;}
    `}>
      <Link to="/" aria-label="الرئيسية"><Wordmark compact /></Link>
      <AccountButton />
    </header>
  );
}

function SideNav() {
  const { isMember, profile } = useAuth();
  return (
    <aside css={css`display:none;@media(min-width:1040px){display:flex;flex-direction:column;gap:24px;position:sticky;top:0;height:100dvh;padding:24px 18px;border-inline-end:1px solid ${color.line};background:${color.white};}`}>
      <Link to="/" aria-label="الرئيسية"><Wordmark /></Link>
      <nav aria-label="الأقسام" css={css`display:grid;gap:2px;`}>
        {[...PRIMARY, ...SECONDARY].map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} css={sideLink}><i.icon size={20} aria-hidden /> {i.label}</NavLink>
        ))}
      </nav>
      <div css={css`margin-top:auto;display:grid;gap:12px;`}>
        {isMember && profile && <p css={css`font-size:.85rem;color:${color.muted};`}>أهلاً {profile.displayName.split(" ")[0]}</p>}
        <AccountButton />
      </div>
    </aside>
  );
}
const sideLink = css`
  display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:${radius.md};font-weight:600;color:${color.inkSoft};font-size:.96rem;
  transition:background .15s,color .15s;
  &:hover{background:${color.paper};color:${color.ink};}
  &.active{background:${color.mist};color:${color.tealDeep};}
`;

function BottomNav({ onMore, dark }: { onMore: () => void; dark: boolean }) {
  return (
    <nav aria-label="التنقل الرئيسي" css={css`
      position:fixed;bottom:0;inset-inline:0;z-index:60;height:calc(var(--nav-h) + var(--safe-bottom));padding-bottom:var(--safe-bottom);
      display:grid;grid-template-columns:repeat(5,1fr);
      background:${dark ? "rgba(10,24,23,.92)" : "rgba(255,255,255,.94)"};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
      border-top:1px solid ${dark ? "rgba(255,255,255,.08)" : color.line};
      @media(min-width:1040px){display:none;}
    `}>
      {PRIMARY.map((i) => <NavLink key={i.to} to={i.to} end={i.end} css={tab(dark)}><i.icon size={22} aria-hidden /><span>{i.label}</span></NavLink>)}
      <button onClick={onMore} css={tab(dark)}><LayoutGrid size={22} aria-hidden /><span>المزيد</span></button>
    </nav>
  );
}
const tab = (dark: boolean) => css`
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:none;
  font-size:.7rem;font-weight:600;color:${dark ? "rgba(255,255,255,.6)" : color.muted};
  &.active{color:${dark ? "#fff" : color.teal};}
  &:active{transform:scale(.94);}
`;

export function Page({ children, width = 680, aside }: { children: ReactNode; width?: number; aside?: ReactNode }) {
  return (
    <div css={css`padding:18px 14px 0;@media(min-width:720px){padding:28px 24px 0;}${aside ? `@media(min-width:1280px){display:grid;grid-template-columns:minmax(0,${width}px) 320px;gap:32px;justify-content:center;}` : ""}`}>
      <div css={css`max-width:${width}px;margin:0 auto;width:100%;`}>{children}</div>
      {aside && <aside css={css`display:none;@media(min-width:1280px){display:grid;gap:20px;align-content:start;position:sticky;top:28px;}`}>{aside}</aside>}
    </div>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div css={css`margin-bottom:18px;`}>
      <h1 css={css`font-size:1.75rem;`}>{title}</h1>
      {sub && <p css={css`color:${color.muted};margin-top:4px;`}>{sub}</p>}
    </div>
  );
}
