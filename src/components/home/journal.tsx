import { PostCard } from "@/components/blog/post-card";
import { Icon } from "@/components/icons";
import { featuredPosts as fixedFeatured, postsForLocale, type BlogPost } from "@/data/blog";
import { useReveal } from "@/hooks/use-departures";
import { blogPath, useI18n } from "@/i18n";

/** Homepage: three featured articles ("Insights & news") between the reviews and contact. */
export function Journal({ posts }: { posts?: BlogPost[] }) {
  const { t, locale } = useI18n();
  const mine = posts?.length ? postsForLocale(posts, locale.code).slice(0, 3) : [];
  const featuredPosts = mine.length ? mine : fixedFeatured;
  const ref = useReveal<HTMLDivElement>();
  const [lead, ...rest] = featuredPosts;
  if (!lead) return null;
  return (
    <section className="journal wrap" id="journal" aria-labelledby="journal-title">
      <div className="results-bar">
        <h2 id="journal-title">{t.journal.title}</h2>
        <a className="journal-all" href={blogPath(locale.code)}>
          {t.journal.all} <Icon name="arrow" />
        </a>
      </div>
      <div className="journal-grid reveal" ref={ref}>
        <PostCard post={lead} variant="lead" />
        <div className="journal-side">
          {rest.map((post) => (
            <PostCard key={post.id} post={post} variant="row" />
          ))}
        </div>
      </div>
      <div className="journal-foot">
        <a className="btn btn-ink" href={blogPath(locale.code)}>
          {t.journal.seeAll} <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}
