import { PostCard, usePostDate } from "@/components/blog/post-card";
import { Icon } from "@/components/icons";
import { contact } from "@/data/gold-estates";
import { blogPosts, findPost, postLocale, postPath, postText, type BlogPost } from "@/data/blog";
import {
  blogPath,
  dictionaries,
  getLocale,
  localeHome,
  locales,
  useI18n,
  type Locale,
} from "@/i18n";

export interface ArticleData {
  id: number;
  /** Language of the text that is shown (may be English when no translation exists). */
  lang: Locale;
  html: string;
}

/** Title, description, social image and language alternates of an article. */
export function articleHead(code: Locale, data: ArticleData | undefined) {
  const post = data ? findPost(data.id) : undefined;
  if (!post) return { meta: [{ title: dictionaries[code].journal.metaTitle }] };
  const text = postText(post, code);
  // Only languages with their own text are separate versions for search engines.
  const versions = locales.filter((l) => postLocale(post, l.code) === l.code);
  return {
    meta: [
      { title: `${text.title} | Gold Estates` },
      { name: "description", content: text.excerpt },
      { property: "og:title", content: text.title },
      { property: "og:description", content: text.excerpt },
      { property: "og:image", content: post.image },
      { property: "og:type", content: "article" },
      { property: "article:published_time", content: post.date },
    ],
    links: [
      ...versions.map((l) => ({
        rel: "alternate",
        hrefLang: l.htmlLang,
        href: postPath(l.code, post),
      })),
      { rel: "alternate", hrefLang: "x-default", href: postPath("en", post) },
    ],
  };
}

/**
 * Up to three other articles: in the reader's language before English fallbacks, same topic
 * before other topics, newest first within each group.
 */
function related(post: BlogPost, code: Locale) {
  const score = (p: BlogPost) =>
    (postLocale(p, code) === "en" && code !== "en" ? 2 : 0) + (p.topic === post.topic ? 0 : 1);
  return blogPosts
    .filter((p) => p.id !== post.id)
    .map((p, i) => ({ p, s: score(p) * 1000 + i }))
    .sort((a, b) => a.s - b.s)
    .slice(0, 3)
    .map(({ p }) => p);
}

export function ArticleView({ data }: { data: ArticleData }) {
  const { t, locale } = useI18n();
  const formatDate = usePostDate();
  const post = findPost(data.id);
  if (!post) return null;
  const text = postText(post, locale.code);
  // Flemish visitors reading the Dutch text get no "translation missing" note.
  const fallback = data.lang !== locale.code && !(locale.code === "nl-be" && data.lang === "nl");
  const home = localeHome(locale.code);

  return (
    <main id="top" className="article-page">
      <article lang={getLocale(data.lang).htmlLang}>
        <header className="article-head wrap">
          <a className="article-back" href={blogPath(locale.code)} lang={locale.htmlLang}>
            <Icon name="left" /> {t.journal.all}
          </a>
          <p className="post-meta" lang={locale.htmlLang}>
            <span className="label">{t.journal.topics[post.topic]}</span>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
          </p>
          <h1>{text.title}</h1>
          {fallback && (
            <p className="article-note" lang={locale.htmlLang}>
              {t.journal.onlyEnglish}
            </p>
          )}
        </header>
        <figure className="article-hero wrap">
          <img src={post.image} alt="" />
        </figure>
        <div className="article-body" dangerouslySetInnerHTML={{ __html: data.html }} />
      </article>

      <aside className="article-cta">
        <div className="wrap article-cta-inner">
          <div>
            <h2>{t.journal.ctaTitle}</h2>
            <p>{t.journal.ctaText}</p>
          </div>
          <div className="article-cta-actions">
            <a className="btn btn-gold" href={`${home}#talk`}>
              {t.nav.letsTalk} <Icon name="arrow" />
            </a>
            <a className="num" href={contact.vipPhoneHref}>
              {contact.vipPhone}
            </a>
          </div>
        </div>
      </aside>

      <section className="journal wrap" aria-labelledby="related-title">
        <div className="results-bar">
          <h2 id="related-title">{t.journal.related}</h2>
          <a className="journal-all" href={blogPath(locale.code)}>
            {t.journal.all} <Icon name="arrow" />
          </a>
        </div>
        <div className="blog-grid">
          {related(post, locale.code).map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      </section>
    </main>
  );
}
