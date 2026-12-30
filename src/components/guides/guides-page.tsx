/**
 * Guides (db/pms/043): the overview and one guide with its questions and answers. The
 * questions also go to search engines and AI assistants as FAQPage data.
 */
import { useEffect, useState } from "react";
import { AskInline, AskSection, splitArticle } from "@/components/blog/article-ask";
import { ArticleTopActions } from "@/components/blog/article-guide";
import type { ArticleCta } from "@/lib/blog-cta.server";
import type { ReportLanding } from "@/lib/reports.server";
import { ReportHero } from "./report-hero";
import { usePostDate } from "@/components/blog/post-card";
import { Byline } from "@/components/byline";
import { authorLd } from "@/lib/people";
import {
  DownloadBar,
  DownloadBox,
  DownloadButton,
  DownloadDialog,
  pdfLocale,
} from "@/components/guides/guide-download";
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

function GuideCard({
  g,
  onDownload,
}: {
  g: GuideSummary;
  /** Without it (the "more guides" row) the card only links to the guide. */
  onDownload?: (g: GuideSummary) => void;
}) {
  const { t, locale } = useI18n();
  const l = pick(g.text, locale.code);
  const text = l ? g.text[l] : undefined;
  if (!text) return null;
  const pdf = onDownload ? pdfLocale(g, locale.code) : null;
  return (
    <article className="book">
      <a className="book-cover" href={guideHref(g, locale.code)} tabIndex={-1} aria-hidden="true">
        {g.image && <img {...cardPhoto(g.image)} alt="" loading="lazy" decoding="async" />}
        <span className="book-title">{text.title}</span>
        <span className="book-brand">Gold Estates</span>
      </a>
      <div className="book-body" lang={l === locale.code ? undefined : getLocale(l!).htmlLang}>
        <h3>
          <a href={guideHref(g, locale.code)}>{text.title}</a>
        </h3>
        <p className="post-excerpt">{text.excerpt}</p>
        <div className="book-actions">
          {pdf && onDownload && <DownloadButton onClick={() => onDownload(g)} short />}
          <a className="book-read" href={guideHref(g, locale.code)}>
            {pdf ? t.library.readLink : t.guides.read} <Icon name="arrow" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function GuidesView({ guides }: { guides: GuideSummary[] }) {
  const { t, locale } = useI18n();
  const list = guides.filter((g) => pick(g.text, locale.code));
  const [open, setOpen] = useState<GuideSummary | null>(null);
  return (
    <main id="top" className="blog-page guides-page">
      <section className="listings-head wrap">
        <h1>{t.guides.title}</h1>
        <p className="listings-intro">{t.guides.intro}</p>
      </section>
      <section className="wrap blog-list">
        {list.length ? (
          <div className="bookshelf">
            {list.map((g) => (
              <GuideCard key={g.id} g={g} onDownload={setOpen} />
            ))}
          </div>
        ) : (
          <p className="guides-empty">
            {t.guides.empty} <a href={`${localeHome(locale.code)}#talk`}>{t.nav.letsTalk}</a>
          </p>
        )}
      </section>
      {open && (
        <DownloadDialog
          guide={open}
          title={open.text[pick(open.text, locale.code)!]!.title}
          onClose={() => setOpen(null)}
        />
      )}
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
            ...(g.published ? { datePublished: g.published } : {}),
            dateModified: g.updated,
            ...(g.image ? { image: abs(g.image) } : {}),
            mainEntityOfPage: abs(path),
            author: authorLd(code, g.author),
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

export function GuideView({
  g,
  others,
}: {
  g: (GuideDetail & { report?: ReportLanding | null }) | null;
  others: GuideSummary[];
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const formatDate = usePostDate();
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
  const pdf = pdfLocale(g, locale.code);
  const [first, second] = splitArticle(g.html, pdf ? 0.33 : 0.45);
  // Conversion (30 Dec 2026): guides had no form and no WhatsApp, only a PDF; the pillar guides
  // rank for "huis kopen ..." searches, so they get the same asks as a blog article: WhatsApp
  // under the photo, the adviser's question halfway and the question form after the FAQ.
  const ask = guideAsk(text.title);
  return (
    <main id="top" className="article-page guide-page">
      <article lang={getLocale(g.lang).htmlLang}>
        <header className="article-head wrap">
          <a className="article-back" href={guidesPath(locale.code)} lang={locale.htmlLang}>
            <Icon name="left" /> {t.guides.all}
          </a>
          <p className="post-meta" lang={locale.htmlLang}>
            <span className="label">{t.guides.allLabel}</span>
            {g.updated && (
              <time dateTime={g.updated.slice(0, 10)}>
                {t.guides.updated} {formatDate(g.updated.slice(0, 10))}
              </time>
            )}
          </p>
          <h1>{text.title}</h1>
          <Byline author={g.author} />
          {other && (
            <p className="article-note" lang={locale.htmlLang}>
              {t.guides.onlyOther}
            </p>
          )}
        </header>
        {g.report ? (
          <ReportHero
            report={g.report}
            title={text.title}
            image={g.image}
            onDownload={() => setOpen(true)}
            canDownload={!!pdf}
          />
        ) : pdf ? (
          <section className="guide-get wrap" id="guide-get" lang={locale.htmlLang}>
            <button
              type="button"
              className="book-cover book-cover-lg"
              onClick={() => setOpen(true)}
              aria-label={t.library.download}
            >
              {g.image && <img {...largePhoto(g.image)} alt="" fetchPriority="high" />}
              <span className="book-title">{text.title}</span>
              <span className="book-brand">Gold Estates</span>
            </button>
            <div className="guide-get-text">
              <p className="label">PDF</p>
              <p className="guide-get-lead">{t.library.extras}</p>
              <DownloadButton onClick={() => setOpen(true)} />
              <a className="guide-get-read" href="#lees">
                {t.library.readOnline} <Icon name="arrow" />
              </a>
            </div>
          </section>
        ) : (
          g.image && (
            <figure className="article-hero wrap">
              <img {...largePhoto(g.image)} alt="" fetchPriority="high" />
            </figure>
          )
        )}
        <ArticleTopActions guide={null} articleTitle={text.title} />
        <div id="lees" />
        {second ? (
          <>
            <div
              className="article-body article-body-a"
              dangerouslySetInnerHTML={{ __html: first }}
            />
            <div className="article-body-ask" lang={locale.htmlLang}>
              {pdf ? <DownloadBox onClick={() => setOpen(true)} /> : <AskInline cta={ask} />}
            </div>
            <div
              className="article-body article-body-b"
              dangerouslySetInnerHTML={{ __html: second }}
            />
          </>
        ) : (
          <div className="article-body" dangerouslySetInnerHTML={{ __html: g.html }} />
        )}
        {pdf && (
          <div className="article-body-ask" lang={locale.htmlLang}>
            <DownloadBox onClick={() => setOpen(true)} end />
          </div>
        )}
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
        <AskSection cta={ask} articleTitle={text.title} />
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
          <div className="bookshelf">
            {more.map((o) => (
              <GuideCard key={o.id} g={o} />
            ))}
          </div>
        </section>
      )}
      {pdf && <DownloadBar onClick={() => setOpen(true)} watch="guide-get" />}
      {open && <DownloadDialog guide={g} title={text.title} onClose={() => setOpen(false)} />}
    </main>
  );
}

/** The ask of a guide: the general question of its country (Dubai when the title says so). */
function guideAsk(title: string): ArticleCta {
  return {
    question: null,
    prefill: null,
    country: /dubai|emiraten|emirates|émirats/i.test(title) ? "ae" : "es",
    place: null,
    homes: [],
    places: [],
    regions: [],
    kind: "kopen",
    guides: [],
  };
}

// Menu and footer share one request per page load (it was fetched twice on every page).
let guideList: Promise<GuideSummary[]> | null = null;
function shuffledGuides() {
  guideList ??= import("@/lib/guides.functions")
    .then((m) => m.getGuides())
    // A different choice on every visit (only in the browser, after loading).
    .then((list) => [...list].sort(() => Math.random() - 0.5))
    .catch((err: unknown) => {
      guideList = null;
      throw err;
    });
  return guideList;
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
    void shuffledGuides()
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
