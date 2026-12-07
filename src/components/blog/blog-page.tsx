import { useMemo, useState } from "react";
import { languageLinks, shareMeta } from "@/lib/seo";
import { PostCard } from "@/components/blog/post-card";
import {
  blogPosts as fixedPosts,
  postsForLocale,
  type BlogPost,
  type BlogTopic,
} from "@/data/blog";
import { blogPath, dictionaries, locales, useI18n, type Locale } from "@/i18n";

/** Page title, description and language alternates for /blog, /nl/blog, … */
export function blogHead(code: Locale) {
  const t = dictionaries[code];
  return {
    meta: [
      { title: t.journal.metaTitle },
      { name: "description", content: t.journal.intro },
      ...shareMeta({
        code,
        title: t.journal.metaTitle,
        description: t.journal.intro,
        path: blogPath(code),
      }),
    ],
    links: [
      ...languageLinks(code, blogPath),
      {
        rel: "alternate",
        type: "application/rss+xml",
        title: t.journal.metaTitle,
        href: `/rss.xml?lang=${code}`,
      },
    ],
  };
}

const topicOrder: BlogTopic[] = ["invest", "buying", "regions", "living", "events"];

/** Overview of every article, newest first, with a topic filter. */
export function BlogView({ posts }: { posts?: BlogPost[] }) {
  const { t, locale } = useI18n();
  const blogPosts = useMemo(
    () => (posts ? postsForLocale(posts, locale.code) : fixedPosts),
    [posts, locale.code],
  );
  const [topic, setTopic] = useState<BlogTopic | "all">("all");
  const list = topic === "all" ? blogPosts : blogPosts.filter((p) => p.topic === topic);
  const [first, ...rest] = list;
  const topics = topicOrder.filter((tp) => blogPosts.some((p) => p.topic === tp));

  return (
    <main id="top" className="blog-page">
      <section className="listings-head wrap">
        <h1>{t.journal.title}</h1>
        <p className="listings-intro">{t.journal.intro}</p>
        <div className="topic-row" role="group" aria-label={t.journal.filter}>
          {(["all", ...topics] as const).map((tp) => (
            <button
              key={tp}
              type="button"
              className="topic-chip"
              aria-pressed={topic === tp}
              onClick={() => setTopic(tp)}
            >
              {tp === "all" ? t.journal.allTopics : t.journal.topics[tp]}
              <span className="num">
                {tp === "all" ? blogPosts.length : blogPosts.filter((p) => p.topic === tp).length}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="wrap blog-list" aria-live="polite">
        {first && <PostCard key={`${topic}-${first.id}`} post={first} variant="lead" showDate />}
        <div className="blog-grid">
          {rest.map((post) => (
            <PostCard key={`${topic}-${post.id}`} post={post} showDate />
          ))}
        </div>
      </section>
    </main>
  );
}
