/**
 * Guides (db/pms/043): the overview and one guide with its questions and answers. The
 * questions also go to search engines and AI assistants as FAQPage data.
 */
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import {
  dictionaries,
  getLocale,
  guidePath,
  guidesPath,
  localeHome,
  locales,
  useI18n,
  type Locale,
} from "@/i18n";
import { cardPhoto, largePhoto } from "@/lib/photo";
import { usePhone } from "@/lib/phone";
import { abs, breadcrumbLd, jsonLd, languageLinks, publisherRef, shareMeta } from "@/lib/seo";
import type { GuideDetail, GuideSummary } from "@/lib/guides.server";

type TextLocale = Exclude<Locale, "fr-be">;

/** Best language for a guide's text (page language, Dutch/Flemish, English, any). */
function pick(text: GuideSummary["text"], code: Locale): TextLocale | undefined {
  const want: TextLocale = code === "fr-be" ? "fr" : code;
  const order: TextLocale[] = [
    want,
    ...(want === "nl-be" ? (["nl"] as const) : want === "nl" ? (["nl-be"] as const) : []),
    "en",
    "nl",
  ];
  return order.find((l) => text[l]) ?? (Object.keys(text)[0] as TextLocale | undefined);
}

/** Address of a guide in a language (its slug in that language, else the best one). */
export function guideHref(g: GuideSummary, code: Locale) {
  const l = pick(g.text, code);
  return l ? guidePath(code, g.text[l]!.slug) : guidesPath(code);
}

export function guidesHead(code: Locale) {
  const t = dictionaries[code].guides;
  return {
    meta: [
      { title: t.metaTitle },
      { name: "description", content: t.metaDescription },
      ...shareMeta({
        code,
        title: t.metaTitle,
        description: t.metaDescription,
        path: guidesPath(code),
      }),
    ],
    links: languageLinks(code, guidesPath),
  };
}

function GuideCard({ g }: { g: GuideSummary }) {
  const { t, locale } = useI18n();
  const l = pick(g.text, locale.code);
  const text = l ? g.text[l] : undefined;
  if (!text) return null;
  return (
    <article className="post post-grid guide-card">
      <a className="post-link" href={guideHref(g, locale.code)}>
        {g.image && (
          <div className="post-media">
            <img {...cardPhoto(g.image)} alt="" loading="lazy" decoding="async" />
          </div>
        )}
        <div className="post-body">
          <p className="post-meta">
            <span className="label">{t.guides.allLabel}</span>
          </p>
          <div lang={l === locale.code ? undefined : getLocale(l!).htmlLang}>
            <h3>{text.title}</h3>
            <p className="post-excerpt">{text.excerpt}</p>
          </div>
          <span className="post-more">
            {t.guides.read} <Icon name="arrow" />
          </span>
        </div>
      </a>
    </article>
  );
}

export function GuidesView({ guides }: { guides: GuideSummary[] }) {
  const { t, locale } = useI18n();
  const list = guides.filter((g) => pick(g.text, locale.code));
  return (
    <main id="top" className="blog-page guides-page">
      <section className="listings-head wrap">
        <h1>{t.guides.title}</h1>
        <p className="listings-intro">{t.guides.intro}</p>
      </section>
      <section className="wrap blog-list">
        {list.length ? (
          <div className="blog-grid">
            {list.map((g) => (
              <GuideCard key={g.id} g={g} />
            ))}
          </div>
        ) : (
          <p className="guides-empty">
            {t.guides.empty} <a href={`${localeHome(locale.code)}#talk`}>{t.nav.letsTalk}</a>
          </p>
        )}
      </section>
    </main>
  );
}

export function guideHead(code: Locale, g: GuideDetail | null) {
  if (!g) return { meta: [{ title: dictionaries[code].guides.title }] };
  const text = g.text[g.lang]!;
  const title = g.seoTitle || `${text.title} | Gold Estates`;
  const description = g.seoDescription || text.excerpt;
  const path = guideHref(g, code);
  // Language versions: only the languages the guide is written in.
  const codes = locales
    .map((l) => l.code)
    .filter((c) => {
      const want = c === "fr-be" ? "fr" : c;
      return Boolean(g.text[want as TextLocale]);
    });
  const t = dictionaries[code];
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...shareMeta({ code, title, description, path, image: g.image || null, type: "article" }),
    ],
    links: languageLinks(code, (c) => guideHref(g, c), codes.length ? codes : [code], path),
    scripts: [
      jsonLd({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Article",
            headline: text.title,
            description,
            inLanguage: getLocale(code).htmlLang,
            dateModified: g.updated,
            ...(g.image ? { image: abs(g.image) } : {}),
            mainEntityOfPage: abs(path),
            author: publisherRef,
            publisher: publisherRef,
          },
          ...(g.faq.length
            ? [
                {
                  "@type": "FAQPage",
                  mainEntity: g.faq.map((f) => ({
                    "@type": "Question",
                    name: f.q,
                    acceptedAnswer: { "@type": "Answer", text: f.a },
                  })),
                },
              ]
            : []),
          breadcrumbLd([
            { name: "Gold Estates", path: localeHome(code) },
            { name: t.guides.title, path: guidesPath(code) },
            { name: text.title, path },
          ]),
        ],
      }),
    ],
  };
}

export function GuideView({ g, others }: { g: GuideDetail | null; others: GuideSummary[] }) {
  const { t, locale } = useI18n();
  const phone = usePhone();
  if (!g) {
    return (
      <main id="top" className="article-page wrap">
        <h1>{t.guides.title}</h1>
        <p>
          <a href={guidesPath(locale.code)}>{t.guides.all}</a>
        </p>
      </main>
    );
  }
  const text = g.text[g.lang]!;
  const other =
    g.lang !== (locale.code === "fr-be" ? "fr" : locale.code) &&
    !(locale.code === "nl-be" && g.lang === "nl");
  const home = localeHome(locale.code);
  const more = others.filter((o) => o.id !== g.id && pick(o.text, locale.code)).slice(0, 3);
  return (
    <main id="top" className="article-page guide-page">
      <article lang={getLocale(g.lang).htmlLang}>
        <header className="article-head wrap">
          <a className="article-back" href={guidesPath(locale.code)} lang={locale.htmlLang}>
            <Icon name="left" /> {t.guides.all}
          </a>
          <p className="post-meta" lang={locale.htmlLang}>
            <span className="label">{t.guides.allLabel}</span>
          </p>
          <h1>{text.title}</h1>
          {other && (
            <p className="article-note" lang={locale.htmlLang}>
              {t.guides.onlyOther}
            </p>
          )}
        </header>
        {g.image && (
          <figure className="article-hero wrap">
            <img {...largePhoto(g.image)} alt="" fetchPriority="high" />
          </figure>
        )}
        <div className="article-body" dangerouslySetInnerHTML={{ __html: g.html }} />
        {g.faq.length > 0 && (
          <section className="guide-faq wrap" aria-labelledby="faq-title">
            <h2 id="faq-title">{t.guides.faqTitle}</h2>
            {g.faq.map((f, i) => (
              <details key={i} className="guide-faq-item" open={i === 0}>
                <summary>{f.q}</summary>
                <div dangerouslySetInnerHTML={{ __html: f.a }} />
              </details>
            ))}
          </section>
        )}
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
            <a className="num" href={phone.href}>
              {phone.display}
            </a>
          </div>
        </div>
      </aside>

      {more.length > 0 && (
        <section className="journal wrap" aria-labelledby="more-guides">
          <div className="results-bar">
            <h2 id="more-guides">{t.guides.more}</h2>
            <a className="journal-all" href={guidesPath(locale.code)}>
              {t.guides.all} <Icon name="arrow" />
            </a>
          </div>
          <div className="blog-grid">
            {more.map((o) => (
              <GuideCard key={o.id} g={o} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

/**
 * Footer and menu: the first guides (order from the PMS) and "All guides". Loaded after the
 * page is shown, so it never slows a page down.
 */
export function GuideLinks({ onPick, max = 4 }: { onPick?: () => void; max?: number }) {
  const { t, locale } = useI18n();
  const [guides, setGuides] = useState<GuideSummary[]>([]);
  useEffect(() => {
    let live = true;
    void import("@/lib/guides.functions")
      .then((m) => m.getGuides())
      .then((list) => live && setGuides(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const shown = guides.filter((g) => pick(g.text, locale.code)).slice(0, max);
  return (
    <ul>
      {shown.map((g) => (
        <li key={g.id}>
          <a href={guideHref(g, locale.code)} onClick={onPick}>
            {g.text[pick(g.text, locale.code)!]!.title}
          </a>
        </li>
      ))}
      <li>
        <a href={guidesPath(locale.code)} onClick={onPick}>
          {t.guides.all}
        </a>
      </li>
    </ul>
  );
}
