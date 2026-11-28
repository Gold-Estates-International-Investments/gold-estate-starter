/**
 * Texts for PMS → SEO & Content → Links (db/pms/066, 067): the first version of a partner page
 * on our site, the ready-made text about Gold Estates for the partner's own site, and the
 * proposal mail. Per kind of site a different offer:
 *  - partner, notary/lawyer, developer, association: a partner page on our site (the preview
 *    link shows it already), the same on theirs, referrals of our clients, a video interview;
 *  - media: ready-to-publish market articles about Spain and Dubai, expert quotes, interviews;
 *  - expat sites and guides: an expert article for their readers, a partner page, an interview.
 * Dutch, French and English; other languages use the English text.
 */
export const SITE = "https://gold-estates.com";

export interface PartnerProspect {
  name: string;
  url: string;
  kind: string;
  market: string;
  language: string | null;
  contact: string | null;
  target_url: string | null;
  page_slug: string | null;
  page_locale: string | null;
  page_status: string;
  page_token: string;
  their_text: string | null;
  youtube: boolean;
}

type Lang = "nl" | "fr" | "en";
export const mailLang = (p: Pick<PartnerProspect, "language" | "page_locale">): Lang => {
  const l = (p.page_locale || p.language || "nl").slice(0, 2);
  return l === "nl" || l === "fr" ? l : "en";
};

export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

/** The address of the partner page; with the preview token while it is a concept. */
export function partnerUrl(p: PartnerProspect) {
  if (!p.page_slug || p.page_status === "geen") return null;
  const loc = p.page_locale || "nl";
  const base = `${SITE}${loc === "en" ? "" : `/${loc}`}/partners/${p.page_slug}`;
  return p.page_status === "live" ? base : `${base}?voorbeeld=${p.page_token}`;
}

const where = (market: string, lang: Lang) =>
  ({
    nl: { es: "Spanje", ae: "Dubai", both: "Spanje en Dubai" },
    fr: { es: "en Espagne", ae: "à Dubaï", both: "en Espagne et à Dubaï" },
    en: { es: "Spain", ae: "Dubai", both: "Spain and Dubai" },
  })[lang][market as "es"] ??
  (lang === "fr" ? "en Espagne et à Dubaï" : lang === "nl" ? "Spanje en Dubai" : "Spain and Dubai");

/** A greeting name only when "contact" is a name, not an e-mail address or a link. */
const greetName = (contact: string | null) =>
  contact && !/[@/]|^https?:|^\+?\d/.test(contact.trim()) ? ` ${contact.trim()}` : "";

// ── the partner page on our site ──────────────────────────────────────────────────────────

export function defaultPage(p: PartnerProspect) {
  const lang = mailLang(p);
  const w = where(p.market, lang);
  const n = p.name;
  const nl: Record<string, [string, string]> = {
    notaris: [
      `Juridische begeleiding bij je aankoop in ${w}, door mensen die je taal en je situatie begrijpen.`,
      `Een woning kopen in ${w} betekent contracten, registraties en regels die anders zijn dan thuis. Daarom raden we onze klanten aan om zich vanaf het begin onafhankelijk juridisch te laten begeleiden.\n\n${n} begeleidt kopers uit het buitenland bij die stappen. Onze klanten kunnen er terecht voor uitleg over de contracten, de controles voor de aankoop en de afwerking bij de overdracht.\n\nZo heb je naast Gold Estates, die je helpt de juiste woning te vinden, ook een juridische partner die alleen jouw belang verdedigt.`,
    ],
    ontwikkelaar: [
      `Een projectontwikkelaar in ${w} met wie we samenwerken voor onze klanten.`,
      `We stellen onze klanten alleen projecten voor van ontwikkelaars die we kennen en waarvan we de manier van werken hebben gezien.\n\n${n} is een van die partners. Via Gold Estates krijg je uitleg in je eigen taal over de projecten, de plannen, het betaalschema en de oplevering, en we volgen je aankoop op tot je de sleutels hebt.`,
    ],
    pers: [
      `${n} brengt nieuws en achtergrond voor wie over wonen of investeren in het buitenland nadenkt.`,
      `Wie een woning in ${w} overweegt, zoekt betrouwbare informatie. ${n} is een van de media die we daarvoor graag aanraden.\n\nGold Estates levert regelmatig marktinformatie en uitleg over kopen in Spanje en Dubai, vanuit wat we elke dag met onze klanten meemaken.`,
    ],
    vereniging: [
      `Een netwerk voor Belgen en Nederlanders in ${w}.`,
      `Wie zich in ${w} vestigt of er investeert, heeft baat bij een netwerk van mensen die de weg al kennen. ${n} brengt die mensen samen.\n\nWe raden onze klanten aan om er aan te sluiten: voor contacten, praktische tips en het gevoel om er sneller thuis te zijn.`,
    ],
  };
  const fr: Record<string, [string, string]> = {
    notaris: [
      `Un accompagnement juridique pour votre achat ${w}, par des personnes qui comprennent votre langue et votre situation.`,
      `Acheter un bien ${w}, ce sont des contrats, des enregistrements et des règles différentes de chez vous. C’est pourquoi nous conseillons à nos clients de se faire accompagner dès le début par un conseil juridique indépendant.\n\n${n} accompagne les acheteurs étrangers dans ces étapes. Nos clients peuvent s’y adresser pour l’explication des contrats, les vérifications avant l’achat et la signature.\n\nAinsi, à côté de Gold Estates, qui vous aide à trouver le bon bien, vous avez un partenaire juridique qui ne défend que vos intérêts.`,
    ],
    ontwikkelaar: [
      `Un promoteur ${w} avec lequel nous travaillons pour nos clients.`,
      `Nous ne proposons à nos clients que des projets de promoteurs que nous connaissons et dont nous avons vu la manière de travailler.\n\n${n} est l’un de ces partenaires. Avec Gold Estates, vous recevez dans votre langue toutes les explications sur les projets, les plans, l’échéancier de paiement et la livraison, et nous suivons votre achat jusqu’à la remise des clés.`,
    ],
    pers: [
      `${n} publie l’actualité et des analyses pour ceux qui envisagent de vivre ou d’investir à l’étranger.`,
      `Qui envisage un bien ${w} cherche une information fiable. ${n} fait partie des médias que nous recommandons volontiers.\n\nGold Estates partage régulièrement des informations sur le marché et sur l’achat en Espagne et à Dubaï, à partir de ce que nous vivons chaque jour avec nos clients.`,
    ],
    vereniging: [
      `Un réseau pour les Belges et les Néerlandais ${w}.`,
      `S’installer ou investir ${w}, c’est plus facile avec un réseau de personnes qui connaissent déjà le terrain. ${n} rassemble ces personnes.\n\nNous conseillons à nos clients de le rejoindre : pour les contacts, les conseils pratiques et pour se sentir plus vite chez soi.`,
    ],
  };
  const en: Record<string, [string, string]> = {
    notaris: [
      `Legal guidance for your purchase in ${w}, from people who understand your language and your situation.`,
      `Buying a home in ${w} means contracts, registrations and rules that differ from home. That is why we advise our clients to have independent legal guidance from the start.\n\n${n} guides foreign buyers through these steps. Our clients can turn to them for an explanation of the contracts, the checks before buying and the completion.\n\nSo next to Gold Estates, who help you find the right home, you have a legal partner who only defends your interests.`,
    ],
    ontwikkelaar: [
      `A property developer in ${w} we work with for our clients.`,
      `We only present projects to our clients from developers we know and whose way of working we have seen.\n\n${n} is one of these partners. Through Gold Estates you get explanations in your own language about the projects, the plans, the payment plan and the handover, and we follow up your purchase until you have the keys.`,
    ],
    pers: [
      `${n} brings news and background for anyone considering living or investing abroad.`,
      `Anyone considering a home in ${w} looks for reliable information. ${n} is one of the media we gladly recommend.\n\nGold Estates regularly shares market information and explanations about buying in Spain and Dubai, based on what we see every day with our clients.`,
    ],
    vereniging: [
      `A network for Belgians and Dutch people in ${w}.`,
      `Settling or investing in ${w} is easier with a network of people who already know the way. ${n} brings these people together.\n\nWe advise our clients to join: for contacts, practical tips and to feel at home sooner.`,
    ],
  };
  const table = { nl, fr, en }[lang];
  const key =
    p.kind === "notaris" || p.kind === "ontwikkelaar" || p.kind === "pers"
      ? p.kind
      : p.kind === "vereniging" || p.kind === "expat"
        ? "vereniging"
        : "notaris";
  const generic =
    p.kind === "partner" || p.kind === "overig" || p.kind === "gids"
      ? {
          nl: [
            `${n} is een partner van Gold Estates voor kopers in ${w}.`,
            `Een woning kopen in het buitenland doe je best met mensen die je kunt vertrouwen. ${n} is een van de partners die we onze klanten aanraden.\n\nGold Estates begeleidt Belgen en Nederlanders bij de aankoop in ${w}, en we brengen onze klanten graag in contact met ${n} wanneer zij die hulp nodig hebben.`,
          ],
          fr: [
            `${n} est un partenaire de Gold Estates pour les acheteurs ${w}.`,
            `Pour acheter un bien à l’étranger, mieux vaut s’entourer de personnes de confiance. ${n} fait partie des partenaires que nous recommandons à nos clients.\n\nGold Estates accompagne les Belges et les Néerlandais dans leur achat ${w}, et nous mettons volontiers nos clients en contact avec ${n} lorsqu’ils ont besoin de ce service.`,
          ],
          en: [
            `${n} is a partner of Gold Estates for buyers in ${w}.`,
            `Buying a home abroad is best done with people you can trust. ${n} is one of the partners we recommend to our clients.\n\nGold Estates helps Belgians and Dutch people buy in ${w}, and we gladly put our clients in touch with ${n} when they need this help.`,
          ],
        }[lang]
      : null;
  const [intro, body] = (generic as [string, string] | null) ?? table[key]!;
  return { title: n, intro, body, slug: slugify(n) };
}

// ── the text about Gold Estates for the partner's site ────────────────────────────────────

export function theirText(p: PartnerProspect) {
  const lang = mailLang(p);
  const link = p.target_url || SITE;
  if (lang === "fr")
    return `Gold Estates – acheter en Espagne et à Dubaï\n\nGold Estates est une entreprise belge qui accompagne les acheteurs belges et néerlandais dans l’achat d’un bien en Espagne (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) et à Dubaï, avec des bureaux à Villajoyosa et à Dubaï. De la recherche à la remise des clés, tout se fait dans votre langue, avec des guides clairs sur les coûts, les démarches et la location.\n\nPlus d’infos : ${link}`;
  if (lang === "en")
    return `Gold Estates – buying in Spain and Dubai\n\nGold Estates is a Belgian company that helps Belgian and Dutch buyers buy a home in Spain (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) and Dubai, with offices in Villajoyosa and Dubai. From the search to the keys, everything is done in your own language, with clear guides on costs, steps and renting out.\n\nMore information: ${link}`;
  return `Gold Estates – kopen in Spanje en Dubai\n\nGold Estates is een Belgisch bedrijf dat Belgen en Nederlanders begeleidt bij de aankoop van een woning in Spanje (Costa Blanca, Costa del Sol, Costa Cálida, Almería, Tenerife) en Dubai, met kantoren in Villajoyosa en Dubai. Van de zoektocht tot de sleutels gebeurt alles in je eigen taal, met duidelijke gidsen over de kosten, de stappen en verhuren.\n\nMeer info: ${link}`;
}

// ── the proposal mail ─────────────────────────────────────────────────────────────────────

export function proposal(p: PartnerProspect) {
  const lang = mailLang(p);
  const hi = greetName(p.contact);
  const preview = partnerUrl(p);
  const page = p.target_url || SITE;
  const text = p.their_text || theirText(p);
  const w = where(p.market, lang);
  const press = p.kind === "pers";
  const expat = p.kind === "expat" || p.kind === "gids";

  if (lang === "fr") {
    const offer = press
      ? `Nous aimerions vous proposer un partenariat de contenu : des articles prêts à publier sur le marché immobilier en Espagne et à Dubaï (coûts, démarches, tendances, questions fréquentes de vos lecteurs), rédigés par notre équipe sur le terrain, avec chiffres sourcés et photos. Nous sommes aussi disponibles pour des citations d’experts ou une interview. En échange, nous vous demandons simplement de mentionner Gold Estates comme source, avec un lien vers ${page}.`
      : expat
        ? `Nous aimerions écrire pour vos lecteurs un article d’expert, prêt à publier, sur l’achat d’un bien ${w} (démarches, coûts, pièges à éviter), avec un lien vers notre guide ${page}.`
        : `Nous orientons régulièrement nos clients belges et néerlandais vers des partenaires de confiance lorsqu’ils ont besoin d’un notaire, d’un avocat, d’une banque ou d’un promoteur. Nous aimerions vous ajouter à ces partenaires.`;
    return `Bonjour${hi},\n\nJe suis Bruno de Gold Estates (gold-estates.com). Nous accompagnons des acheteurs belges et néerlandais pour l’achat d’un bien en Espagne et à Dubaï.\n\nEn découvrant ${p.name}, nous avons vu que nous pourrions bien collaborer. ${offer}\n\n${
      preview
        ? `Pour vous montrer concrètement comment nous vous présenterions, nous avons déjà préparé une page sur notre site (aperçu, pas encore publiée) :\n${preview}\n\n`
        : ""
    }Seriez-vous d’accord de faire de même sur votre site ? Pour vous faciliter la tâche, voici un texte prêt à l’emploi :\n\n---\n${text}\n---\n\n${
      p.youtube || !press
        ? `Nous développons aussi notre chaîne YouTube pour nos clients belges et néerlandais. Une courte interview vidéo avec vous (par exemple sur les questions que les acheteurs posent le plus) serait très précieuse pour eux, et renforcerait nos deux pages.\n\n`
        : ""
    }Seriez-vous ouvert à un court échange cette semaine ou la suivante ?\n\nBien à vous,\nBruno\nGold Estates\n${SITE}`;
  }
  if (lang === "en") {
    const offer = press
      ? `We would like to propose a content partnership: ready-to-publish articles about the property market in Spain and Dubai (costs, steps, trends, the questions your readers ask most), written by our team on the ground, with sourced figures and photos. We are also available for expert quotes or an interview. In return we only ask you to mention Gold Estates as the source, with a link to ${page}.`
      : expat
        ? `We would like to write a ready-to-publish expert article for your readers about buying a home in ${w} (steps, costs, pitfalls), with a link to our guide ${page}.`
        : `We regularly refer our Belgian and Dutch clients to trusted partners when they need a notary, a lawyer, a bank or a developer. We would like to add you to these partners.`;
    return `Hello${hi},\n\nI’m Bruno from Gold Estates (gold-estates.com). We help Belgian and Dutch buyers buy a home in Spain and Dubai.\n\nWhen we came across ${p.name}, we saw that we could work well together. ${offer}\n\n${
      preview
        ? `To show you exactly how we would present you, we have already prepared a page on our site (a preview, not published yet):\n${preview}\n\n`
        : ""
    }Would you be willing to do the same on your site? To make it easy, here is a ready-to-use text:\n\n---\n${text}\n---\n\n${
      p.youtube || !press
        ? `We are also building our YouTube channel for our Belgian and Dutch clients. A short video interview with you (for example about the questions buyers ask most) would be very valuable to them, and would make both our pages stronger.\n\n`
        : ""
    }Would you be open to a short call this week or next?\n\nKind regards,\nBruno\nGold Estates\n${SITE}`;
  }
  const offer = press
    ? `We stellen graag een samenwerking voor rond inhoud: kant-en-klare artikels over de vastgoedmarkt in Spanje en Dubai (kosten, stappen, tendensen, de vragen die jullie lezers het meest stellen), geschreven door ons team ter plaatse, met cijfers en bronnen en met foto's. We staan ook klaar voor uitspraken als expert of een interview. In ruil vragen we alleen dat jullie Gold Estates als bron vermelden, met een link naar ${page}.`
    : expat
      ? `We schrijven graag voor jullie lezers een kant-en-klaar artikel als expert over een woning kopen in ${w} (stappen, kosten, valkuilen), met een link naar onze gids ${page}.`
      : `We verwijzen onze Belgische en Nederlandse klanten regelmatig door naar partners die we vertrouwen, wanneer ze een notaris, een advocaat, een bank of een projectontwikkelaar nodig hebben. Jullie zouden we graag aan die partners toevoegen.`;
  return `Dag${hi},\n\nIk ben Bruno van Gold Estates (gold-estates.com). We begeleiden Belgen en Nederlanders bij de aankoop van een woning in Spanje en Dubai.\n\nToen we ${p.name} leerden kennen, zagen we dat we goed zouden kunnen samenwerken. ${offer}\n\n${
    preview
      ? `Om te tonen hoe we jullie zouden voorstellen, hebben we al een pagina op onze site klaargezet (een voorbeeld, nog niet gepubliceerd):\n${preview}\n\n`
      : ""
  }Zouden jullie hetzelfde willen doen op jullie site? Om het makkelijk te maken, is hier een tekst die jullie meteen kunnen gebruiken:\n\n---\n${text}\n---\n\n${
    p.youtube || !press
      ? `We bouwen ook ons YouTube-kanaal uit voor onze Belgische en Nederlandse klanten. Een kort video-interview met jullie (bijvoorbeeld over de vragen die kopers het vaakst stellen) zou voor hen heel waardevol zijn, en maakt onze beide pagina's nog sterker.\n\n`
      : ""
  }Staan jullie open voor een kort gesprek deze of volgende week?\n\nVriendelijke groeten,\nBruno\nGold Estates\n${SITE}`;
}
