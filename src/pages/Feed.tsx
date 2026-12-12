import { css } from "@emotion/react";
import { useSearchParams } from "react-router-dom";
import { Newspaper } from "lucide-react";
import { useInView, usePostFeed } from "../lib/data";
import { useSeo } from "../lib/seo";
import { Page, PageTitle } from "../components/Shell";
import { PostCard } from "../components/PostCard";
import { Chip, EmptyState, ErrorState, PostSkeleton } from "../components/ui";
import type { PostType } from "../lib/types";

const FILTERS: { key: string; label: string; types?: PostType[] }[] = [
  { key: "all", label: "الكل" },
  { key: "news", label: "أخبار وإعلانات", types: ["news", "announcement"] },
  { key: "media", label: "صور", types: ["photo", "album"] },
  { key: "achievement", label: "إنجازات", types: ["achievement"] },
  { key: "discussion", label: "حوارات", types: ["discussion"] },
  { key: "article", label: "مقالات", types: ["article"] },
  { key: "video", label: "فيديو", types: ["video"] },
  { key: "competition", label: "مسابقات", types: ["competition"] },
];

export default function Feed() {
  useSeo({ title: "موجز المدرسة", description: "كل جديد متوسطة المنذر بن عمرو الأنصاري بترتيب زمني." });
  const [sp, setSp] = useSearchParams();
  const f = FILTERS.find((x) => x.key === sp.get("f")) ?? FILTERS[0];
  const feed = usePostFeed(f.types ? (f.types.length === 1 ? { type: f.types[0] } : { types: f.types }) : {});
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); });

  return (
    <Page>
      <PageTitle title="موجز المدرسة" sub="كل جديد المدرسة أولاً بأول." />
      <div role="toolbar" aria-label="تصفية المنشورات" css={css`display:flex;gap:8px;overflow-x:auto;margin:0 -14px 16px;padding:0 14px 4px;scrollbar-width:none;&::-webkit-scrollbar{display:none;}`}>
        {FILTERS.map((x) => <Chip key={x.key} active={x.key === f.key} onClick={() => setSp(x.key === "all" ? {} : { f: x.key }, { replace: true })}>{x.label}</Chip>)}
      </div>
      <div css={css`display:grid;gap:14px;`}>
        {feed.items.map((p) => <PostCard key={p.id} post={p} />)}
        {feed.loading && <><PostSkeleton /><PostSkeleton /></>}
        {feed.error && <ErrorState message={feed.error} onRetry={feed.reload} />}
        {!feed.loading && !feed.error && feed.items.length === 0 && <EmptyState icon={<Newspaper size={24} />} title="ما فيه منشورات في هذا القسم" body="جرّب تصنيفاً آخر." />}
        {feed.done && feed.items.length > 5 && <p css={css`text-align:center;color:#647A77;font-size:.88rem;padding:12px;`}>وصلت لآخر المنشورات</p>}
        <div ref={sentinel} aria-hidden />
      </div>
    </Page>
  );
}
