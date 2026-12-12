import { css } from "@emotion/react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as Mo from "motion/react-m";
import { Award, ChevronLeft, Play, Trophy } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useAchievements, usePostFeed } from "../lib/data";
import { fmtGreg, fmtHijri, fmtRelative, fmtWeekday, greeting } from "../lib/format";
import { useSeo } from "../lib/seo";
import { LatticeBg } from "../components/Logo";
import { PostCard, postLink } from "../components/PostCard";
import { CompetitionEntry, competitionPhase } from "../components/CompetitionEntry";
import { Img, mediaKey } from "../components/MediaView";
import { ytPoster } from "../lib/media";
import { EmptyState, ErrorState, PostSkeleton, SectionHeader, Skeleton } from "../components/ui";
import { color, ease, radius } from "../theme/tokens";
import type { Post } from "../lib/types";

export default function Home() {
  useSeo({ title: "الرئيسية", description: "المجتمع الرقمي لمتوسطة المنذر بن عمرو الأنصاري: أخبار المدرسة، الأنشطة، المقالات، والمسابقات." });
  const featured = usePostFeed({ featured: true, pageSize: 3 });
  const latest = usePostFeed({ types: ["news", "announcement", "photo", "album", "discussion", "achievement"], pageSize: 5 });
  const shorts = usePostFeed({ type: "video", pageSize: 8 });
  const articles = usePostFeed({ type: "article", pageSize: 3 });
  const comps = usePostFeed({ type: "competition", pageSize: 6 });
  const photos = usePostFeed({ types: ["photo", "album"], pageSize: 6 });

  const daily = useMemo(() => comps.items.find((p) => p.competition?.daily && competitionPhase(p) === "active") ?? null, [comps.items]);
  const activeComps = comps.items.filter((p) => p !== daily && competitionPhase(p) !== "ended").slice(0, 3);
  const heroPost = featured.items[0] ?? latest.items.find((p) => p.media?.some((m) => m.kind === "image")) ?? null;

  return (
    <div>
      <Welcome />
      <div css={css`padding:0 14px;display:grid;grid-template-columns:minmax(0,1fr);gap:36px;max-width:1120px;margin:0 auto;@media(min-width:720px){padding:0 24px;}`}>
        <div css={css`display:grid;grid-template-columns:minmax(0,1fr);gap:20px;@media(min-width:960px){grid-template-columns:1.35fr 1fr;align-items:start;}`}>
          {featured.loading && !heroPost ? <Skeleton h={340} r={radius.lg} /> : heroPost ? <Featured post={heroPost} /> : null}
          <DailyQuestion post={daily} loading={comps.loading} />
        </div>

        {(shorts.loading || shorts.items.length > 0) && (
          <section>
            <SectionHeader title="مقاطع قصيرة" action={<Link to="/shorts">شاهد الكل</Link>} />
            <div css={rail}>
              {shorts.loading && !shorts.items.length ? [0, 1, 2, 3].map((i) => <Skeleton key={i} h={240} w={135} r={radius.md} style={{ flexShrink: 0 }} />)
                : shorts.items.map((p) => <ShortThumb key={p.id} post={p} />)}
            </div>
          </section>
        )}

        <div css={css`display:grid;grid-template-columns:minmax(0,1fr);gap:36px;@media(min-width:960px){grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);}`}>
          <section>
            <SectionHeader title="آخر المنشورات" action={<Link to="/feed">الموجز كامل</Link>} />
            <div css={css`display:grid;gap:14px;`}>
              {latest.error && <ErrorState message={latest.error} onRetry={latest.reload} />}
              {latest.loading && !latest.items.length && <><PostSkeleton /><PostSkeleton /></>}
              {!latest.loading && !latest.items.length && !latest.error && <EmptyState title="ما فيه منشورات للحين" body="أول ما تنشر الإدارة خبراً بيظهر هنا." />}
              {latest.items.filter((p) => p.id !== heroPost?.id).slice(0, 4).map((p) => <PostCard key={p.id} post={p} />)}
            </div>
          </section>
          <div css={css`display:grid;gap:36px;align-content:start;`}>
            <Excellence />
            {activeComps.length > 0 && (
              <section>
                <SectionHeader title="مسابقات قائمة" action={<Link to="/competitions">كل المسابقات</Link>} />
                <div css={css`display:grid;gap:10px;`}>{activeComps.map((p) => <CompRow key={p.id} post={p} />)}</div>
              </section>
            )}
            {articles.items.length > 0 && (
              <section>
                <SectionHeader title="من المجلة" action={<Link to="/magazine">المجلة</Link>} />
                <div css={css`display:grid;`}>{articles.items.map((p, i) => <ArticleRow key={p.id} post={p} first={i === 0} />)}</div>
              </section>
            )}
          </div>
        </div>

        {photos.items.length > 0 && (
          <section>
            <SectionHeader title="من أنشطتنا" action={<Link to="/gallery">المعرض</Link>} />
            <div css={css`display:grid;grid-template-columns:repeat(3,1fr);gap:4px;border-radius:${radius.lg};overflow:hidden;@media(min-width:720px){grid-template-columns:repeat(6,1fr);}`}>
              {photos.items.flatMap((p) => p.media.filter((m) => m.kind === "image").slice(0, 2).map((m) => ({ p, m }))).slice(0, 6).map(({ p, m }) => (
                <Link key={mediaKey(m)} to={`/p/${p.id}`} aria-label={p.title}><Img m={m} ratio="1/1" /></Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** لحظة الترحيب: التاريخ الهجري بخط كبير على ملمس الروشان — نبض اليوم المدرسي. */
function Welcome() {
  const { profile, isMember } = useAuth();
  const [now] = useState(() => new Date());
  const first = isMember && profile ? profile.displayName.split(" ")[0] : null;
  return (
    <section css={css`position:relative;overflow:hidden;background:${color.mist};margin-bottom:22px;@media(min-width:720px){margin:20px 24px 28px;border-radius:${radius.lg};}`}>
      <LatticeBg opacity={0.07} />
      <Mo.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, ease }}
        css={css`position:relative;padding:26px 18px 24px;max-width:1120px;margin:0 auto;display:grid;gap:4px;@media(min-width:720px){padding:40px 36px;}`}>
        <p css={css`font-size:1rem;font-weight:600;color:${color.tealDeep};`}>{greeting()}{first ? ` يا ${first}` : ""}، {fmtWeekday(now)}</p>
        <h1 css={css`font-size:clamp(2rem, 8vw, 3.4rem);font-weight:700;line-height:1.15;color:${color.ink};`}>{fmtHijri(now)}</h1>
        <p css={css`color:${color.muted};font-size:.92rem;`}>{fmtGreg(now)} · متوسطة المنذر بن عمرو الأنصاري</p>
      </Mo.div>
    </section>
  );
}

function Featured({ post }: { post: Post }) {
  const img = post.media.find((m) => m.kind === "image") ?? post.media[0];
  return (
    <Link to={postLink(post)} css={css`position:relative;display:block;border-radius:${radius.lg};overflow:hidden;background:${color.ink};color:#fff;aspect-ratio:4/5;@media(min-width:600px){aspect-ratio:16/11;}
      &:hover img{transform:scale(1.02);} img{transition:transform .6s ${"cubic-bezier(.22,1,.36,1)"};}`}>
      {img ? <Img m={img} fill eager full /> : <div css={css`position:absolute;inset:0;background:${color.tealDeep};`} />}
      <div css={css`position:absolute;inset:0;background:linear-gradient(to top, rgba(10,30,29,.88) 0%, rgba(10,30,29,.2) 55%, transparent 75%);`} />
      <div css={css`position:absolute;inset-inline:0;bottom:0;padding:20px;display:grid;gap:6px;`}>
        <span css={css`font-size:.8rem;font-weight:600;opacity:.85;`}>أبرز الأخبار · {fmtRelative(post.publishAt)}</span>
        <h2 css={css`font-size:clamp(1.25rem,4.5vw,1.75rem);line-height:1.35;`}>{post.title}</h2>
      </div>
    </Link>
  );
}

function DailyQuestion({ post, loading }: { post: Post | null; loading: boolean }) {
  return (
    <section aria-labelledby="dq" css={css`background:#fff;border:1px solid ${color.line};border-radius:${radius.lg};padding:20px;display:grid;gap:12px;`}>
      <h2 id="dq" css={css`font-size:1rem;color:${color.date};display:flex;align-items:center;gap:8px;`}><Trophy size={18} /> سؤال اليوم</h2>
      {loading ? <><Skeleton h={22} w="85%" /><Skeleton h={48} /><Skeleton h={48} /></>
        : post ? <CompetitionEntry post={post} />
        : <p css={css`color:${color.muted};`}>ما فيه سؤال لليوم بعد. ترقّب سؤال بكرة!</p>}
    </section>
  );
}

function ShortThumb({ post }: { post: Post }) {
  const v = post.media.find((m) => m.kind === "video");
  return (
    <Link to={`/shorts?v=${post.id}`} css={css`position:relative;flex-shrink:0;width:135px;aspect-ratio:9/16;border-radius:${radius.md};overflow:hidden;background:${color.ink};color:#fff;scroll-snap-align:start;`}>
      {v?.yt && <img src={ytPoster(v.yt)} alt="" loading="lazy" css={css`width:100%;height:100%;object-fit:cover;`} />}
      <div css={css`position:absolute;inset:0;background:linear-gradient(to top, rgba(0,0,0,.7), transparent 50%);`} />
      <Play size={18} fill="#fff" css={css`position:absolute;top:10px;inset-inline-start:10px;`} aria-hidden />
      <p css={css`position:absolute;bottom:8px;inset-inline:8px;font-size:.8rem;font-weight:600;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;`}>{post.title}</p>
    </Link>
  );
}

function CompRow({ post }: { post: Post }) {
  const phase = competitionPhase(post);
  return (
    <Link to={`/competitions/${post.id}`} css={css`display:flex;gap:12px;align-items:center;padding:14px;border-radius:${radius.md};background:#fff;border:1px solid ${color.line};&:hover{border-color:${color.mistDeep};}`}>
      <span css={css`display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:${color.dateWash};color:${color.date};flex-shrink:0;`}><Trophy size={20} /></span>
      <span css={css`flex:1;min-width:0;`}>
        <span css={css`display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`}>{post.title}</span>
        <span css={css`font-size:.8rem;color:${color.muted};`}>{phase === "upcoming" ? "قريباً" : "المشاركة مفتوحة"}</span>
      </span>
      <ChevronLeft size={18} color={color.muted} aria-hidden />
    </Link>
  );
}

function ArticleRow({ post, first }: { post: Post; first: boolean }) {
  return (
    <Link to={`/magazine/${post.id}`} css={css`display:grid;gap:4px;padding:14px 0;border-top:${first ? 0 : `1px solid ${color.line}`};&:hover h3{color:${color.teal};}`}>
      <span css={css`font-size:.8rem;color:${color.muted};`}>{post.authorName} · {post.readMinutes ?? 2} د قراءة</span>
      <h3 css={css`font-size:1.05rem;line-height:1.5;transition:color .15s;`}>{post.title}</h3>
    </Link>
  );
}

function Excellence() {
  const { items, loading } = useAchievements(6);
  const sow = items.find((a) => a.kind === "student_of_week");
  const cow = items.find((a) => a.kind === "class_of_week");
  if (loading) return <Skeleton h={140} r={radius.lg} />;
  if (!sow && !cow) return null;
  return (
    <section aria-labelledby="exc" css={css`position:relative;overflow:hidden;border-radius:${radius.lg};background:${color.dateWash};padding:20px;display:grid;gap:14px;`}>
      <h2 id="exc" css={css`font-size:1rem;color:${color.date};display:flex;gap:8px;align-items:center;`}><Award size={18} /> إنجاز يستحق التقدير</h2>
      {sow && (
        <div>
          <p css={css`font-size:.8rem;color:${color.muted};`}>طالب الأسبوع</p>
          <p css={css`font-size:1.35rem;font-weight:700;`}>{sow.studentName}</p>
          <p css={css`font-size:.88rem;color:${color.inkSoft};`}>{sow.className} · {sow.title}</p>
        </div>
      )}
      {cow && (
        <div css={css`border-top:1px solid #EADBBE;padding-top:12px;`}>
          <p css={css`font-size:.8rem;color:${color.muted};`}>الفصل المتميز</p>
          <p css={css`font-weight:700;`}>{cow.className} — {cow.title}</p>
        </div>
      )}
      <Link to="/excellence" css={css`font-weight:700;color:${color.date};font-size:.9rem;`}>لوحة التميز كاملة</Link>
    </section>
  );
}

const rail = css`display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px;margin-inline:-14px;padding-inline:14px;scrollbar-width:none;&::-webkit-scrollbar{display:none;}`;
