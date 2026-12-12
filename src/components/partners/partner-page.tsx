/**
 * Partner pages (db/pms/067): the overview of organisations we work with, and one partner.
 * A partner page has one language (its URL carries it). A concept opens only with its secret
 * preview link (?voorbeeld=…), shows a banner and is never indexed.
 */
import { Icon } from "@/components/icons";
import { dictionaries, getLocale, localeHome, useI18n, type Locale } from "@/i18n";
import { abs, breadcrumbLd, jsonLd, shareMeta } from "@/lib/seo";
import { usePhone } from "@/lib/phone";
import { REGIONS, regionPath, townPath } from "@/lib/areas";
import { PropertyVideo } from "@/components/listings/property-video";
import type { PartnerPage, PartnerSummary, PlaceType } from "@/lib/partners.server";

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
  /** Places (db/pms/093): a hotel to stay during viewings, a restaurant, a museum, … */
  places: Record<PlaceType, string>;
  practical: string;
  address: string;
  phone: string;
  website: string;
  photosLabel: string;
  photosSoon: string;
  video: string;
  videoSoon: string;
  videoSoonText: string;
  stayTitle: string;
  stayText: (name: string, area: string) => string;
  nearTitle: string;
  nearText: (name: string, area: string) => string;
  homesIn: (town: string) => string;
  homesRegion: (region: string) => string;
  plan: string;
  inTown: (town: string) => string;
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
  places: {
    hotel: "Hotel",
    restaurant: "Restaurant",
    attractie: "Bezienswaardigheid",
    park: "Park",
    museum: "Museum",
    golf: "Golfbaan",
    strandclub: "Strandclub",
    overig: "Aanrader",
  },
  practical: "Praktisch",
  address: "Adres",
  phone: "Telefoon",
  website: "Website",
  photosLabel: "Beelden",
  photosSoon: "Eigen beelden volgen na onze opnames ter plaatse, met toestemming van de partner.",
  video: "Video-interview",
  videoSoon: "Video-interview: binnenkort",
  videoSoonText:
    "We filmen binnenkort ter plaatse een interview. Het verschijnt hier en op ons YouTube-kanaal.",
  stayTitle: "Combineer je verblijf met een vastgoedbezichtiging",
  stayText: (name, area) =>
    `Kom je woningen bezichtigen in ${area}? Vanuit ${name} plan je je bezichtigingen in alle rust. Een adviseur van Gold Estates stelt je programma samen, begeleidt je ter plaatse en spreekt je taal.`,
  nearTitle: "Woningen in de buurt",
  nearText: (name, area) =>
    `Ben je in de buurt van ${name}? Bekijk ons aanbod in ${area} of plan een bezichtiging met een adviseur van Gold Estates.`,
  homesIn: (town) => `Nieuwbouw in ${town}`,
  homesRegion: (region) => `Ons aanbod: ${region}`,
  plan: "Plan een bezichtiging",
  inTown: (town) => `in ${town}`,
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
  places: {
    hotel: "Hôtel",
    restaurant: "Restaurant",
    attractie: "À découvrir",
    park: "Parc",
    museum: "Musée",
    golf: "Golf",
    strandclub: "Club de plage",
    overig: "Recommandé",
  },
  practical: "Infos pratiques",
  address: "Adresse",
  phone: "Téléphone",
  website: "Site web",
  photosLabel: "Images",
  photosSoon:
    "Nos propres images suivront après notre tournage sur place, avec l’accord du partenaire.",
  video: "Interview vidéo",
  videoSoon: "Interview vidéo : bientôt",
  videoSoonText:
    "Nous tournerons bientôt une interview sur place. Elle paraîtra ici et sur notre chaîne YouTube.",
  stayTitle: "Combinez votre séjour avec une visite immobilière",
  stayText: (name, area) =>
    `Vous venez visiter des biens à ${area} ? Depuis ${name}, vous planifiez vos visites en toute sérénité. Un conseiller Gold Estates organise votre programme, vous accompagne sur place et parle votre langue.`,
  nearTitle: "Des biens à proximité",
  nearText: (name, area) =>
    `Vous êtes près de ${name} ? Découvrez notre offre à ${area} ou planifiez une visite avec un conseiller Gold Estates.`,
  homesIn: (town) => `Neuf à ${town}`,
  homesRegion: (region) => `Notre offre : ${region}`,
  plan: "Planifier une visite",
  inTown: (town) => `à ${town}`,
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
  places: {
    hotel: "Hotel",
    restaurant: "Restaurant",
    attractie: "Attraction",
    park: "Park",
    museum: "Museum",
    golf: "Golf course",
    strandclub: "Beach club",
    overig: "Recommended",
  },
  practical: "Practical",
  address: "Address",
  phone: "Phone",
  website: "Website",
  photosLabel: "Images",
  photosSoon:
    "Our own images will follow after our shoot on location, with the partner’s permission.",
  video: "Video interview",
  videoSoon: "Video interview: coming soon",
  videoSoonText:
    "We will film an interview on location soon. It will appear here and on our YouTube channel.",
  stayTitle: "Combine your stay with a property viewing",
  stayText: (name, area) =>
    `Coming to view homes in ${area}? From ${name} you can plan your viewings at ease. A Gold Estates adviser puts your programme together, goes with you on location and speaks your language.`,
  nearTitle: "Homes nearby",
  nearText: (name, area) =>
    `Near ${name}? See our homes in ${area} or plan a viewing with a Gold Estates adviser.`,
  homesIn: (town) => `New homes in ${town}`,
  homesRegion: (region) => `Our homes: ${region}`,
  plan: "Plan a viewing",
  inTown: (town) => `in ${town}`,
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
  places: {
    hotel: "Hotel",
    restaurant: "Restaurante",
    attractie: "Lugar de interés",
    park: "Parque",
    museum: "Museo",
    golf: "Campo de golf",
    strandclub: "Club de playa",
    overig: "Recomendado",
  },
  practical: "Información práctica",
  address: "Dirección",
  phone: "Teléfono",
  website: "Web",
  photosLabel: "Imágenes",
  photosSoon: "Nuestras propias imágenes llegarán tras el rodaje en el lugar.",
  video: "Entrevista en vídeo",
  videoSoon: "Entrevista en vídeo: próximamente",
  videoSoonText:
    "Pronto grabaremos una entrevista en el lugar. Se publicará aquí y en nuestro canal de YouTube.",
  stayTitle: "Combina tu estancia con una visita a viviendas",
  stayText: (name, area) =>
    `¿Vienes a ver viviendas en ${area}? Desde ${name} planificas tus visitas con tranquilidad. Un asesor de Gold Estates prepara tu programa, te acompaña y habla tu idioma.`,
  nearTitle: "Viviendas cerca",
  nearText: (name, area) =>
    `¿Estás cerca de ${name}? Mira nuestra oferta en ${area} o planifica una visita con un asesor de Gold Estates.`,
  homesIn: (town) => `Obra nueva en ${town}`,
  homesRegion: (region) => `Nuestra oferta: ${region}`,
  plan: "Planificar una visita",
  inTown: (town) => `en ${town}`,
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
  places: {
    hotel: "Hotel",
    restaurant: "Restaurant",
    attractie: "Sehenswürdigkeit",
    park: "Park",
    museum: "Museum",
    golf: "Golfplatz",
    strandclub: "Beachclub",
    overig: "Empfehlung",
  },
  practical: "Praktisches",
  address: "Adresse",
  phone: "Telefon",
  website: "Website",
  photosLabel: "Bilder",
  photosSoon: "Eigene Bilder folgen nach unseren Aufnahmen vor Ort.",
  video: "Video-Interview",
  videoSoon: "Video-Interview: demnächst",
  videoSoonText:
    "Wir drehen demnächst ein Interview vor Ort. Es erscheint hier und auf unserem YouTube-Kanal.",
  stayTitle: "Verbinden Sie Ihren Aufenthalt mit einer Besichtigung",
  stayText: (name, area) =>
    `Sie besichtigen Immobilien in ${area}? Vom ${name} aus planen Sie Ihre Besichtigungen in Ruhe. Ein Berater von Gold Estates stellt Ihr Programm zusammen, begleitet Sie vor Ort und spricht Ihre Sprache.`,
  nearTitle: "Immobilien in der Nähe",
  nearText: (name, area) =>
    `Sie sind in der Nähe von ${name}? Sehen Sie unser Angebot in ${area} oder planen Sie eine Besichtigung mit einem Berater von Gold Estates.`,
  homesIn: (town) => `Neubau in ${town}`,
  homesRegion: (region) => `Unser Angebot: ${region}`,
  plan: "Besichtigung planen",
  inTown: (town) => `in ${town}`,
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
  places: {
    hotel: "Hotel",
    restaurant: "Restauracja",
    attractie: "Atrakcja",
    park: "Park",
    museum: "Muzeum",
    golf: "Pole golfowe",
    strandclub: "Klub plażowy",
    overig: "Polecamy",
  },
  practical: "Informacje praktyczne",
  address: "Adres",
  phone: "Telefon",
  website: "Strona",
  photosLabel: "Zdjęcia",
  photosSoon: "Własne zdjęcia pojawią się po naszych nagraniach na miejscu.",
  video: "Wywiad wideo",
  videoSoon: "Wywiad wideo: wkrótce",
  videoSoonText: "Wkrótce nagramy wywiad na miejscu. Pojawi się tutaj i na naszym kanale YouTube.",
  stayTitle: "Połącz pobyt z oglądaniem nieruchomości",
  stayText: (name, area) =>
    `Przyjeżdżasz oglądać nieruchomości w ${area}? Z ${name} spokojnie zaplanujesz oglądanie. Doradca Gold Estates przygotuje program, będzie Ci towarzyszył na miejscu i mówi Twoim językiem.`,
  nearTitle: "Nieruchomości w pobliżu",
  nearText: (name, area) =>
    `Jesteś w pobliżu ${name}? Zobacz naszą ofertę w ${area} lub zaplanuj oglądanie z doradcą Gold Estates.`,
  homesIn: (town) => `Nowe nieruchomości w ${town}`,
  homesRegion: (region) => `Nasza oferta: ${region}`,
  plan: "Zaplanuj oglądanie",
  inTown: (town) => `w ${town}`,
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

/** schema.org type per kind of place; organisations (notaries, media, …) stay Organization. */
const SCHEMA_TYPE: Record<PlaceType, string> = {
  hotel: "Hotel",
  restaurant: "Restaurant",
  attractie: "TouristAttraction",
  park: "Park",
  museum: "Museum",
  golf: "GolfCourse",
  strandclub: "LocalBusiness",
  overig: "LocalBusiness",
};

const regionOf = (p: PartnerPage) => REGIONS.find((r) => r.key === p.region);

/** The partner as a schema.org place or organisation: name, address, phone, website. */
function partnerLd(code: Locale, p: PartnerPage) {
  const country = p.market === "ae" ? "AE" : p.market === "es" ? "ES" : undefined;
  const hasAddress = Boolean(p.address || p.postcode || p.town);
  return {
    "@context": "https://schema.org",
    "@type": p.placeType ? SCHEMA_TYPE[p.placeType] : "Organization",
    name: p.name,
    url: p.url,
    ...(p.phone ? { telephone: p.phone } : {}),
    ...(p.logo ? { logo: p.logo } : {}),
    ...(p.intro ? { description: p.intro } : {}),
    ...(hasAddress
      ? {
          address: {
            "@type": "PostalAddress",
            ...(p.address ? { streetAddress: p.address } : {}),
            ...(p.postcode ? { postalCode: p.postcode } : {}),
            ...(p.town ? { addressLocality: p.town } : {}),
            ...(country ? { addressCountry: country } : {}),
          },
        }
      : {}),
    subjectOf: { "@type": "WebPage", url: abs(partnerPath(code, p.slug)) },
  };
}

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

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
  // A place gets a short title for search results ("H10 Estepona Palace: Hotel in Estepona");
  // the long page title stays the H1.
  const title =
    p.placeType && p.town
      ? `${p.name}: ${w.places[p.placeType]} ${w.inTown(p.town)} | Gold Estates`
      : `${p.title} | ${w.title} | Gold Estates`;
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
    scripts: [
      jsonLd(partnerLd(code, p)),
      ...(p.status === "live"
        ? [
            jsonLd(
              breadcrumbLd([
                { name: "Gold Estates", path: localeHome(code) },
                { name: w.title, path: partnersPath(code) },
                { name: p.name, path },
              ]),
            ),
          ]
        : []),
    ],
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
              <span className="partner-kind">
                {p.place_type && p.place_type in w.places
                  ? w.places[p.place_type as PlaceType]
                  : (w.kinds[p.kind] ?? w.kinds["overig"])}
                {p.town ? ` · ${p.town}` : ""}
              </span>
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
  const region = regionOf(p);
  const photos = Array.isArray(p.photos) ? p.photos.filter((ph) => ph && ph.alt) : [];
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
            <span className="label">
              {p.placeType ? w.places[p.placeType] : (w.kinds[p.kind] ?? w.kinds["overig"])}
            </span>
          </p>
          {p.logo && <img className="partner-logo" src={p.logo} alt={p.name} />}
          <h1>{p.title}</h1>
          {p.intro && <p className="partners-lead">{p.intro}</p>}
        </header>
        <div className="article-body">
          {paragraphs(p.body).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
          {(p.address || p.phone) && (
            <section className="partner-facts" aria-label={w.practical}>
              <h2>{w.practical}</h2>
              <dl>
                {(p.address || p.postcode || p.town) && (
                  <div>
                    <dt>{w.address}</dt>
                    <dd>
                      {[p.address, [p.postcode, p.town].filter(Boolean).join(" ")]
                        .filter(Boolean)
                        .join(", ")}
                    </dd>
                  </div>
                )}
                {p.phone && (
                  <div>
                    <dt>{w.phone}</dt>
                    <dd>
                      <a href={telHref(p.phone)}>{p.phone}</a>
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{w.website}</dt>
                  <dd>
                    <a href={p.url} target="_blank" rel="noopener">
                      {p.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                    </a>
                  </dd>
                </div>
              </dl>
            </section>
          )}
          <p>
            <a className="btn btn-gold partner-visit" href={p.url} target="_blank" rel="noopener">
              {w.visit}: {p.name} <Icon name="arrow" />
            </a>
          </p>
          {photos.length > 0 && (
            <section className="partner-photos" aria-label={w.photosLabel}>
              <div className="partner-photo-grid">
                {photos.map((ph, i) =>
                  ph.url ? (
                    <img key={i} src={ph.url} alt={ph.alt} loading="lazy" />
                  ) : (
                    <div key={i} className="partner-photo-soon" role="img" aria-label={ph.alt}>
                      <span>{ph.alt}</span>
                    </div>
                  ),
                )}
              </div>
              {photos.some((ph) => !ph.url) && <p className="partner-note">{w.photosSoon}</p>}
            </section>
          )}
          {p.video ? (
            <section className="partner-video" aria-label={w.video}>
              <h2>{w.video}</h2>
              <PropertyVideo url={p.video} title={`${w.video}: ${p.name}`} poster={undefined} />
            </section>
          ) : (
            p.videoSoon && (
              <section className="partner-video-soon" aria-label={w.videoSoon}>
                <h2>{w.videoSoon}</h2>
                <p>{w.videoSoonText}</p>
              </section>
            )
          )}
          {region && (
            <section className="partner-homes">
              <h2>{p.placeType === "hotel" ? w.stayTitle : w.nearTitle}</h2>
              <p>
                {(p.placeType === "hotel" ? w.stayText : w.nearText)(
                  p.name,
                  p.town ?? region.name[locale.code],
                )}
              </p>
              <ul className="partner-homes-links">
                {p.town && (
                  <li>
                    <a href={townPath(locale.code, region, p.town)}>
                      {w.homesIn(p.town)} <Icon name="arrow" />
                    </a>
                  </li>
                )}
                <li>
                  <a href={regionPath(locale.code, region)}>
                    {w.homesRegion(region.name[locale.code])} <Icon name="arrow" />
                  </a>
                </li>
                <li>
                  <a href={`${home}#talk`}>
                    {w.plan} <Icon name="arrow" />
                  </a>
                </li>
              </ul>
            </section>
          )}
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
