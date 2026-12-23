import { Byline } from "@/components/byline";
import { authorLd } from "@/lib/people";
import { PostCard, usePostDate } from "@/components/blog/post-card";
import { largePhoto } from "@/lib/photo";
import {
  abs,
  breadcrumbLd,
  jsonLd,
  languageLinks,
  publisherRef,
  shareMeta,
  SITE_ORIGIN,
} from "@/lib/seo";
import { Icon } from "@/components/icons";
import { postLocale, postPath, postText, postVersions, type BlogPost } from "@/data/blog";
import type { ArticleCta } from "@/lib/blog-cta.server";
import { AskSection, splitArticle } from "@/components/blog/article-ask";
import { AlertBox, KindCta } from "@/components/blog/article-alert";
import { ArticleGuideOffer, ArticleTopActions } from "@/components/blog/article-guide";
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
  /** The article and up to three related ones (from the database, see lib/blog-route). */
  post: BlogPost;
  related: BlogPost[];
  /** The adviser's question and matching homes (db/pms/070); null when it could not be read. */
  cta?: ArticleCta | null;
  /** Questions and answers (refreshed articles): a block on the page and FAQPage data. */
  faq?: Array<{ q: string; a: string }>;
}

/** Title, description, social image and language alternates of an article. */
export function articleHead(code: Locale, data: ArticleData | undefined) {
  const post = data?.post;
  if (!post) return { meta: [{ title: dictionaries[code].journal.metaTitle }] };
  const text = postText(post, code);
  // Only languages with their own text are versions for search engines (the Belgian
  // versions count with the Dutch and French text they show).
  const versions = postVersions(post);
  const path = postPath(code, post);
  // A page in a language without its own text shows another language: not a separate page.
  const own = versions.includes(code);
  const lang = postLocale(post, code);
  const canonical = own ? path : postPath(versions[0] ?? lang, post);
  const author = post.author ?? "Gold Estates";
  return {
    meta: [
      { title: `${text.title} | Gold Estates` },
      { name: "description", content: text.excerpt },
      ...shareMeta({
        code,
        title: text.title,
        description: text.excerpt,
        path,
        image: post.image,
        type: "article",
      }),
      { property: "article:published_time", content: post.published ?? post.date },
      ...(post.updated ? [{ property: "article:modified_time", content: post.date }] : []),
    ],
    links: languageLinks(code, (c) => postPath(c, post), versions, canonical),
    scripts: [
      jsonLd({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: text.title,
        description: text.excerpt,
        image: post.image ? [abs(post.image)] : undefined,
        datePublished: post.published ?? post.date,
        dateModified: post.date,
        inLanguage: getLocale(lang).htmlLang,
        mainEntityOfPage: abs(canonical),
        author: authorLd(code, author),
        publisher: {
          "@type": "Organization",
          name: "Gold Estates",
          ...publisherRef,
          logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/assets/logo-positive.svg` },
        },
      }),
      ...(data.faq?.length
        ? [
            jsonLd({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: data.faq.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a.replace(/<[^>]+>/g, "") },
              })),
            }),
          ]
        : []),
      jsonLd(
        breadcrumbLd([
          { name: "Gold Estates", path: localeHome(code) },
          { name: dictionaries[code].nav.blog, path: blogPath(code) },
          { name: text.title, path },
        ]),
      ),
    ],
  };
}

export function ArticleView({ data }: { data: ArticleData }) {
  const { t, locale } = useI18n();
  const formatDate = usePostDate();
  const post = data.post;
  if (!post) return null;
  const text = postText(post, locale.code);
  // Flemish visitors reading the Dutch text get no "translation missing" note.
  const fallback =
    data.lang !== locale.code &&
    !(locale.code === "nl-be" && data.lang === "nl") &&
    !(locale.code === "fr-be" && data.lang === "fr");
  const [first, second] = splitArticle(data.html);

  return (
    <main id="top" className="article-page">
      <article lang={getLocale(data.lang).htmlLang}>
        <header className="article-head wrap">
          <a className="article-back" href={blogPath(locale.code)} lang={locale.htmlLang}>
            <Icon name="left" /> {t.journal.all}
          </a>
          <p className="post-meta" lang={locale.htmlLang}>
            <span className="label">{t.journal.topics[post.topic]}</span>
            <time dateTime={post.date}>
              {post.updated ? `${t.journal.updated} ` : ""}
              {formatDate(post.date)}
            </time>
          </p>
          <h1>{text.title}</h1>
          <Byline author={post.author} />
          {fallback && (
            <p className="article-note" lang={locale.htmlLang}>
              {t.journal.onlyEnglish}
            </p>
          )}
        </header>
        <figure id="article-hero" className="article-hero wrap">
          <img {...largePhoto(post.image)} alt="" fetchPriority="high" />
        </figure>
        <ArticleTopActions guide={data.cta?.pdfGuide} articleTitle={text.title} />
        {data.cta?.pillars?.length ? (
          <nav className="kind-cta article-pillars wrap" aria-label={t.alert.cta.kopen}>
            <p className="label">{t.alert.cta.kopen}</p>
            <ul>
              {data.cta.pillars.map((g) => (
                <li key={g.href}>
                  <a href={g.href}>{g.title}</a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {second ? (
          <>
            <div
              className="article-body article-body-a"
              dangerouslySetInnerHTML={{ __html: first }}
            />
            <div className="article-body-ask">
              <AlertBox cta={data.cta} />
            </div>
            <div
              className="article-body article-body-b"
              dangerouslySetInnerHTML={{ __html: second }}
            />
          </>
        ) : (
          <div className="article-body" dangerouslySetInnerHTML={{ __html: data.html }} />
        )}
        {data.faq && data.faq.length > 0 && (
          <section className="guide-faq wrap" aria-labelledby="faq-title">
            <h2 id="faq-title">{t.guides.faqTitle}</h2>
            {data.faq.map((f, i) => (
              <details key={i} className="guide-faq-item" open={i === 0}>
                <summary>{f.q}</summary>
                <div dangerouslySetInnerHTML={{ __html: f.a }} />
              </details>
            ))}
          </section>
        )}
      </article>

      <ArticleGuideOffer guide={data.cta?.pdfGuide} articleTitle={text.title} />
      <KindCta cta={data.cta} />
      <AskSection cta={data.cta} articleTitle={text.title} />
      <div className="wrap alert-end-wrap">
        <AlertBox cta={data.cta} end />
      </div>

      <section className="journal wrap" aria-labelledby="related-title">
        <div className="results-bar">
          <h2 id="related-title">{t.journal.related}</h2>
          <a className="journal-all" href={blogPath(locale.code)}>
            {t.journal.all} <Icon name="arrow" />
          </a>
        </div>
        <div className="blog-grid">
          {data.related.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      </section>
    </main>
  );
}
