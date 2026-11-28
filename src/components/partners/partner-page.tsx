/**
 * Partner pages (db/pms/067): the overview of organisations we work with, and one partner.
 * A partner page has one language (its URL carries it). A concept opens only with its secret
 * preview link (?voorbeeld=…), shows a banner and is never indexed.
 */
import { Icon } from "@/components/icons";
import { dictionaries, getLocale, localeHome, useI18n, type Locale } from "@/i18n";
import { abs, breadcrumbLd, jsonLd, shareMeta } from "@/lib/seo";
import { usePhone } from "@/lib/phone";
import type { PartnerPage, PartnerSummary } from "@/lib/partners.server";

export { localeForPartners, partnerLocale, partnerPath, partnersPath } from "@/lib/partner-paths";
import { partnerLocale, partnerPath, partnersPath } from "@/lib/partner-paths";

type Words = {
  title: string;
  intro: string;
  meta: string;
  none: string;
  visit: string;
  all: string;
  draft: string;
  kinds: Record<string, string>;
  why: string;
  whyText: string;
};

const NL: Words = {
  title: "Onze partners",
  intro:
    "Wie in Spanje of Dubai koopt, heeft meer nodig dan een woning: een notaris, een advocaat, een bank, mensen die de streek kennen. Dit zijn de organisaties waarmee we samenwerken en die we onze klanten met vertrouwen aanraden.",
  meta: "De organisaties waarmee Gold Estates samenwerkt in Spanje en Dubai: notarissen, advocaten, projectontwikkelaars, verenigingen en media.",
  none: "Binnenkort stellen we hier onze partners voor.",
  visit: "Bezoek de website",
  all: "Alle partners",
  draft:
    "Voorbeeld: deze pagina is nog niet gepubliceerd. Zo zouden we jullie voorstellen op gold-estates.com.",
  kinds: {
    partner: "Partner",
    ontwikkelaar: "Projectontwikkelaar",
    notaris: "Juridisch advies",
    pers: "Media",
    expat: "Expatgemeenschap",
    vereniging: "Vereniging",
    gids: "Gids",
    overig: "Partner",
  },
  why: "Waarom we samenwerken",
  whyText:
    "Gold Estates begeleidt Belgen en Nederlanders bij de aankoop van een woning in Spanje en Dubai. We werken alleen samen met organisaties die we zelf aan onze klanten aanraden.",
};

const FR: Words = {
  title: "Nos partenaires",
  intro:
    "Acheter en Espagne ou à Dubaï demande plus qu’un bien : un notaire, un avocat, une banque, des personnes qui connaissent la région. Voici les organisations avec lesquelles nous travaillons et que nous recommandons en confiance à nos clients.",
  meta: "Les organisations avec lesquelles Gold Estates travaille en Espagne et à Dubaï : notaires, avocats, promoteurs, associations et médias.",
  none: "Nous présenterons bientôt nos partenaires ici.",
  visit: "Visiter le site",
  all: "Tous les partenaires",
  draft:
    "Aperçu : cette page n’est pas encore publiée. Voici comment nous vous présenterions sur gold-estates.com.",
  kinds: {
    partner: "Partenaire",
    ontwikkelaar: "Promoteur",
    notaris: "Conseil juridique",
    pers: "Média",
    expat: "Communauté d’expatriés",
    vereniging: "Association",
    gids: "Guide",
    overig: "Partenaire",
  },
  why: "Pourquoi nous travaillons ensemble",
  whyText:
    "Gold Estates accompagne des acheteurs belges et néerlandais pour l’achat d’un bien en Espagne et à Dubaï. Nous ne travaillons qu’avec des organisations que nous recommandons nous-mêmes à nos clients.",
};

const EN: Words = {
  title: "Our partners",
  intro:
    "Buying in Spain or Dubai takes more than a home: a notary, a lawyer, a bank, people who know the area. These are the organisations we work with and recommend to our clients with confidence.",
  meta: "The organisations Gold Estates works with in Spain and Dubai: notaries, lawyers, developers, associations and media.",
  none: "We will introduce our partners here soon.",
  visit: "Visit the website",
  all: "All partners",
  draft:
    "Preview: this page is not published yet. This is how we would present you on gold-estates.com.",
  kinds: {
    partner: "Partner",
    ontwikkelaar: "Property developer",
    notaris: "Legal advice",
    pers: "Media",
    expat: "Expat community",
    vereniging: "Association",
    gids: "Guide",
    overig: "Partner",
  },
  why: "Why we work together",
  whyText:
    "Gold Estates helps Belgian and Dutch buyers buy a home in Spain and Dubai. We only work with organisations we recommend to our own clients.",
};

const ES: Words = {
  ...EN,
  title: "Nuestros socios",
  intro:
    "Comprar en España o Dubái requiere algo más que una vivienda: un notario, un abogado, un banco, personas que conocen la zona. Estas son las organizaciones con las que trabajamos y que recomendamos con confianza a nuestros clientes.",
  meta: "Las organizaciones con las que Gold Estates colabora en España y Dubái: notarios, abogados, promotores, asociaciones y medios.",
  none: "Pronto presentaremos aquí a nuestros socios.",
  visit: "Visitar la web",
  all: "Todos los socios",
  draft:
    "Vista previa: esta página aún no está publicada. Así os presentaríamos en gold-estates.com.",
  kinds: {
    partner: "Socio",
    ontwikkelaar: "Promotora",
    notaris: "Asesoría jurídica",
    pers: "Medios",
    expat: "Comunidad expat",
    vereniging: "Asociación",
    gids: "Guía",
    overig: "Socio",
  },
  why: "Por qué colaboramos",
  whyText:
    "Gold Estates acompaña a compradores belgas y neerlandeses en la compra de una vivienda en España y Dubái. Solo colaboramos con organizaciones que recomendamos a nuestros propios clientes.",
};

const DE: Words = {
  ...EN,
  title: "Unsere Partner",
  intro:
    "Wer in Spanien oder Dubai kauft, braucht mehr als eine Immobilie: einen Notar, einen Anwalt, eine Bank, Menschen, die die Gegend kennen. Mit diesen Organisationen arbeiten wir zusammen und empfehlen sie unseren Kunden mit gutem Gewissen.",
  meta: "Die Organisationen, mit denen Gold Estates in Spanien und Dubai zusammenarbeitet: Notare, Anwälte, Bauträger, Verbände und Medien.",
  none: "Bald stellen wir hier unsere Partner vor.",
  visit: "Website besuchen",
  all: "Alle Partner",
  draft:
    "Vorschau: Diese Seite ist noch nicht veröffentlicht. So würden wir Sie auf gold-estates.com vorstellen.",
  kinds: {
    partner: "Partner",
    ontwikkelaar: "Bauträger",
    notaris: "Rechtsberatung",
    pers: "Medien",
    expat: "Expat-Community",
    vereniging: "Verband",
    gids: "Ratgeber",
    overig: "Partner",
  },
  why: "Warum wir zusammenarbeiten",
  whyText:
    "Gold Estates begleitet belgische und niederländische Käufer beim Kauf einer Immobilie in Spanien und Dubai. Wir arbeiten nur mit Organisationen zusammen, die wir unseren eigenen Kunden empfehlen.",
};

const PL: Words = {
  ...EN,
  title: "Nasi partnerzy",
  intro:
    "Zakup w Hiszpanii lub Dubaju to coś więcej niż mieszkanie: notariusz, prawnik, bank, ludzie, którzy znają okolicę. Oto organizacje, z którymi współpracujemy i które z przekonaniem polecamy naszym klientom.",
  meta: "Organizacje, z którymi Gold Estates współpracuje w Hiszpanii i Dubaju: notariusze, prawnicy, deweloperzy, stowarzyszenia i media.",
  none: "Wkrótce przedstawimy tu naszych partnerów.",
  visit: "Odwiedź stronę",
  all: "Wszyscy partnerzy",
  draft:
    "Podgląd: ta strona nie jest jeszcze opublikowana. Tak przedstawilibyśmy Państwa na gold-estates.com.",
  why: "Dlaczego współpracujemy",
  whyText:
    "Gold Estates pomaga kupującym z Belgii i Holandii w zakupie nieruchomości w Hiszpanii i Dubaju. Współpracujemy tylko z organizacjami, które sami polecamy naszym klientom.",
};

export function partnerWords(code: Locale): Words {
  const base = getLocale(code).htmlLang.slice(0, 2);
  return base === "nl"
    ? NL
    : base === "fr"
      ? FR
      : base === "es"
        ? ES
        : base === "de"
          ? DE
          : base === "pl"
            ? PL
            : EN;
}

const paragraphs = (text: string | null) =>
  (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export function partnersHead(code: Locale) {
  const w = partnerWords(code);
  const title = `${w.title} | Gold Estates`;
  return {
    meta: [
      { title },
      { name: "description", content: w.meta },
      ...shareMeta({ code, title, description: w.meta, path: partnersPath(code) }),
    ],
    links: [{ rel: "canonical", href: abs(partnersPath(code)) }],
  };
}

export function partnerHead(code: Locale, p: PartnerPage | null) {
  if (!p) return { meta: [{ title: "Gold Estates" }, { name: "robots", content: "noindex" }] };
  const w = partnerWords(code);
  const title = `${p.title} | ${w.title} | Gold Estates`;
  const description = (p.intro ?? w.whyText).slice(0, 155);
  const path = partnerPath(code, p.slug);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...(p.status === "live" ? [] : [{ name: "robots", content: "noindex, nofollow" }]),
      ...shareMeta({ code, title, description, path, image: p.logo }),
    ],
    links: p.status === "live" ? [{ rel: "canonical", href: abs(path) }] : [],
    scripts:
      p.status === "live"
        ? [
            jsonLd(
              breadcrumbLd([
                { name: "Gold Estates", path: localeHome(code) },
                { name: w.title, path: partnersPath(code) },
                { name: p.name, path },
              ]),
            ),
          ]
        : [],
  };
}

export function PartnersView({ partners }: { partners: PartnerSummary[] }) {
  const { locale } = useI18n();
  const w = partnerWords(locale.code);
  return (
    <main id="top" className="article-page partners-page">
      <header className="article-head wrap">
        <h1>{w.title}</h1>
        <p className="partners-lead">{w.intro}</p>
      </header>
      <section className="wrap partners-list" aria-label={w.title}>
        {partners.length === 0 && <p>{w.none}</p>}
        {partners.map((p) => {
          const code = partnerLocale(p);
          return (
            <a key={p.slug} className="partner-card" href={partnerPath(code, p.slug)}>
              {p.logo && <img src={p.logo} alt="" loading="lazy" />}
              <span className="partner-kind">{w.kinds[p.kind] ?? w.kinds["overig"]}</span>
              <strong lang={getLocale(code).htmlLang}>{p.name}</strong>
              {p.intro && (
                <span className="partner-intro" lang={getLocale(code).htmlLang}>
                  {p.intro}
                </span>
              )}
            </a>
          );
        })}
      </section>
    </main>
  );
}

export function PartnerView({ p }: { p: PartnerPage | null }) {
  const { t, locale } = useI18n();
  const phone = usePhone();
  const w = partnerWords(locale.code);
  if (!p) {
    return (
      <main id="top" className="article-page wrap">
        <h1>{w.title}</h1>
        <p>
          <a href={partnersPath(locale.code)}>{w.all}</a>
        </p>
      </main>
    );
  }
  const home = localeHome(locale.code);
  return (
    <main id="top" className="article-page partner-page">
      {p.status !== "live" && (
        <p className="partner-draft" role="status">
          {w.draft}
        </p>
      )}
      <article>
        <header className="article-head wrap">
          <a className="article-back" href={partnersPath(locale.code)}>
            <Icon name="left" /> {w.all}
          </a>
          <p className="post-meta">
            <span className="label">{w.kinds[p.kind] ?? w.kinds["overig"]}</span>
          </p>
          {p.logo && <img className="partner-logo" src={p.logo} alt={p.name} />}
          <h1>{p.title}</h1>
          {p.intro && <p className="partners-lead">{p.intro}</p>}
        </header>
        <div className="article-body">
          {paragraphs(p.body).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
          <p>
            <a className="btn btn-gold partner-visit" href={p.url} target="_blank" rel="noopener">
              {w.visit}: {p.name} <Icon name="arrow" />
            </a>
          </p>
          <h2>{w.why}</h2>
          <p>{w.whyText}</p>
        </div>
      </article>
      <aside className="article-cta">
        <div className="wrap article-cta-inner">
          <div>
            <h2>{dictionaries[locale.code].journal.ctaTitle}</h2>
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
    </main>
  );
}
