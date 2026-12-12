import { css } from "@emotion/react";
import { useMemo, useState } from "react";
import { Images } from "lucide-react";
import { useCategories, useInView, usePostFeed } from "../lib/data";
import { useSeo } from "../lib/seo";
import { Page, PageTitle } from "../components/Shell";
import { Img, mediaKey } from "../components/MediaView";
import { Lightbox } from "../components/Lightbox";
import { Protected } from "../components/Protected";
import { Chip, EmptyState, ErrorState, Skeleton } from "../components/ui";
import { radius } from "../theme/tokens";
import type { Media, Post } from "../lib/types";

const monthFmt = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { month: "long", year: "numeric" });

export default function Gallery() {
  useSeo({ title: "معرض المدرسة", description: "صور الأنشطة والمناسبات والرحلات والمشاريع في متوسطة المنذر." });
  const feed = usePostFeed({ types: ["photo", "album", "achievement", "news"], pageSize: 18 });
  const cats = useCategories("gallery");
  const [cat, setCat] = useState<string | null>(null);
  const [open, setOpen] = useState<{ items: Media[]; i: number; caption: string } | null>(null);
  const sentinel = useInView<HTMLDivElement>(() => { if (!feed.loading && !feed.done) void feed.loadMore(); });

  const groups = useMemo(() => {
    const posts = feed.items.filter((p) => p.media?.some((m) => m.kind === "image") && (!cat || p.categoryId === cat));
    const g = new Map<string, Post[]>();
    for (const p of posts) { const k = monthFmt.format(p.publishAt.toDate()); g.set(k, [...(g.get(k) ?? []), p]); }
    return [...g.entries()];
  }, [feed.items, cat]);

  return (
    <Page width={1040}>
      <PageTitle title="المعرض" sub="لحظات من أنشطتنا ومناسباتنا." />
      {cats.length > 0 && (
        <div css={css`display:flex;gap:8px;overflow-x:auto;margin:0 -14px 18px;padding:0 14px 4px;scrollbar-width:none;`}>
          <Chip active={!cat} onClick={() => setCat(null)}>الكل</Chip>
          {cats.map((c) => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}
        </div>
      )}
      {groups.map(([month, posts]) => (
        <section key={month} css={css`margin-bottom:28px;`}>
          <h2 css={css`font-size:1rem;margin-bottom:10px;color:#3D5755;`}>{month}</h2>
          <div css={css`columns:2;column-gap:6px;@media(min-width:720px){columns:3;}@media(min-width:1040px){columns:4;}`}>
            {posts.flatMap((p) => p.media.filter((m) => m.kind === "image").map((m, i, arr) => (
              <button key={mediaKey(m, i)} onClick={() => setOpen({ items: arr, i, caption: p.title })} aria-label={`${p.title} — صورة ${i + 1}`}
                css={css`display:block;width:100%;border:0;padding:0;margin:0 0 6px;break-inside:avoid;border-radius:${radius.sm};overflow:hidden;background:none;`}>
                <Protected enabled={p.protected === true}><Img m={m} /></Protected>
              </button>
            )))}
          </div>
        </section>
      ))}
      {feed.loading && <div css={css`display:grid;grid-template-columns:1fr 1fr;gap:6px;`}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={180} />)}</div>}
      {feed.error && <ErrorState message={feed.error} onRetry={feed.reload} />}
      {!feed.loading && !groups.length && !feed.error && <EmptyState icon={<Images size={24} />} title="المعرض فاضي للحين" />}
      <div ref={sentinel} />
      {open && <Lightbox items={open.items} start={open.i} caption={open.caption} onClose={() => setOpen(null)} />}
    </Page>
  );
}
