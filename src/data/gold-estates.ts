/**
 * Gold Estates content.
 *
 * Listings are kept here as sample data for the design. In production they should come
 * from the CMS/PMS (AI Studio Cloud Backend, HighLevel custom objects or a property feed)
 * through a server function, so new listings never need a code change.
 */

export type Country = "es" | "ae";
export type Scope = Country | "both";
export type PropertyType = "apartment" | "penthouse" | "villa";
export type PropertyStatus = "new" | "resale";
export type PropertyTag = "sea" | "beach" | "golf" | "pool" | "yield" | "city";

/** Selling points of a Dubai project (db/pms/037, from Alnair): only what the source states. */
export interface Offer {
  /** Paid until handover / at and after handover, e.g. "60/40" (DLD fee excluded). */
  plan?: string;
  booking?: number;
  construction?: number;
  handover?: number;
  /** Share paid after handover (post-handover payment plan). */
  post?: number;
  postPeriod?: string;
  dldWaiver?: boolean;
  stage?: "eoi" | "launch" | "announcement" | "ready";
  /** Expected handover, e.g. "Q4 2027". */
  handoverAt?: string;
  /** Construction progress in %. */
  progress?: number;
}

export interface Listing {
  id: string;
  c: Country;
  region: string;
  town: string;
  type: PropertyType;
  status: PropertyStatus;
  title: string;
  m2: number;
  beds: number;
  /** 0 bedrooms known from the source: a studio (not "unknown"). */
  studio?: boolean;
  baths: number;
  price: number;
  tags: PropertyTag[];
  img: string;
  /** Placeholder listing until real Dubai stock is available. */
  sample?: boolean;
  /** Database id (homes from the PMS). */
  pid?: number;
  /** Fixed keywords of the home's address in the page's language (db/pms/089). */
  slug?: string;
  featured?: boolean;
  /** In option (reserved) in the PMS. */
  reserved?: boolean;
  /** Dubai selling points shown as labels on the photo. */
  offer?: Offer;
}

export interface BoardRow {
  c: Country;
  region: string;
  known: string;
  flight: string;
  tz: string;
}

export const countryName: Record<Country, string> = { es: "Spain", ae: "Dubai" };

// Copied from the old website (it disappears when the domain moves).
const GE = "/assets/site/";
const US = (id: string) => `https://images.unsplash.com/${id}?w=900&q=78&auto=format&fit=crop`;

export const listings: Listing[] = [
  {
    id: "GE-BLR B202",
    c: "es",
    region: "Costa Blanca North",
    town: "Villajoyosa",
    type: "apartment",
    status: "resale",
    title: "Blue Line apartment with sea views",
    m2: 83,
    beds: 2,
    baths: 2,
    price: 630000,
    tags: ["sea", "beach"],
    img:
      GE + "apartment-resale-la-villajoyosa-vila-joiosa-la-villajoyosa-vila-joiosa_237956_md.jpg",
  },
  {
    id: "GE-PS 2.07",
    c: "es",
    region: "Costa Blanca North",
    town: "Playa del Torres",
    type: "apartment",
    status: "resale",
    title: "Pure Sea, move-in ready",
    m2: 120,
    beds: 3,
    baths: 2,
    price: 1045000,
    tags: ["sea", "beach"],
    img: GE + "apartment-resale-villajoyosa-playa-del-torres_311949_md.jpg",
  },
  {
    id: "GE-ICO 3-7.11",
    c: "es",
    region: "Costa de Tenerife",
    town: "Costa Adeje",
    type: "penthouse",
    status: "new",
    title: "Top-floor penthouse over the Atlantic",
    m2: 360,
    beds: 3,
    baths: 4,
    price: 2620000,
    tags: ["sea", "beach"],
    img: GE + "penthouse-new-build-callao-salvaje-costa-adeje_16925_md.jpg",
  },
  {
    id: "GE-GC MONET V46",
    c: "es",
    region: "Costa del Sol",
    town: "Ojén · Palo Alto",
    type: "villa",
    status: "new",
    title: "Villa by Minotti in Palo Alto",
    m2: 920,
    beds: 4,
    baths: 6,
    price: 3600000,
    tags: ["sea", "golf", "pool"],
    img: GE + "villa-new-build-ojen-palo-alto_20149_md.jpg",
  },
  {
    id: "AE-SAMPLE-01",
    c: "ae",
    region: "Palm Jumeirah",
    town: "Palm Jumeirah",
    type: "apartment",
    status: "new",
    title: "Beachfront residence on the Palm",
    m2: 145,
    beds: 2,
    baths: 3,
    price: 1450000,
    tags: ["sea", "beach", "yield", "pool"],
    img: US("photo-1546412414-e1885259563a"),
    sample: true,
  },
  {
    id: "GE-PS 2.03",
    c: "es",
    region: "Costa Blanca North",
    town: "Playa del Torres",
    type: "apartment",
    status: "resale",
    title: "Pure Sea, three bedrooms",
    m2: 150,
    beds: 3,
    baths: 2,
    price: 695000,
    tags: ["sea", "golf", "beach"],
    img: GE + "apartment-resale-villajoyosa-playa-del-torres_237865_md.jpg",
  },
  {
    id: "AE-SAMPLE-02",
    c: "ae",
    region: "Downtown Dubai",
    town: "Downtown",
    type: "apartment",
    status: "new",
    title: "One-bedroom with Burj Khalifa view",
    m2: 78,
    beds: 1,
    baths: 1,
    price: 540000,
    tags: ["yield", "city"],
    img: US("photo-1582672060674-bc2bd808a8b5"),
    sample: true,
  },
  {
    id: "AE-SAMPLE-03",
    c: "ae",
    region: "Dubai Hills Estate",
    town: "Dubai Hills",
    type: "villa",
    status: "new",
    title: "Family villa on the golf course",
    m2: 410,
    beds: 5,
    baths: 6,
    price: 3200000,
    tags: ["golf", "pool", "yield"],
    img: US("photo-1613490493576-7fde63acd811"),
    sample: true,
  },
  {
    id: "GE-BLR B601",
    c: "es",
    region: "Costa Blanca North",
    town: "Villajoyosa",
    type: "penthouse",
    status: "resale",
    title: "Blue Line duplex penthouse",
    m2: 84,
    beds: 2,
    baths: 2,
    price: 720000,
    tags: ["sea", "golf"],
    img: GE + "penthouse-resale-la-villajoyosa-vila-joiosa-03570_237933_md.jpg",
  },
  {
    id: "AE-SAMPLE-04",
    c: "ae",
    region: "Business Bay",
    town: "Business Bay",
    type: "penthouse",
    status: "new",
    title: "Canal-side penthouse, sky terrace",
    m2: 260,
    beds: 3,
    baths: 4,
    price: 2350000,
    tags: ["yield", "city"],
    img: US("photo-1526495124232-a04e1849168c"),
    sample: true,
  },
];

/** Departure board = region navigation. Dubai regions are placeholders until confirmed. */
export const board: BoardRow[] = [
  {
    c: "es",
    region: "Costa Blanca North",
    known: "Villajoyosa, Altea, Jávea · sea and mountains",
    flight: "2 h 20 · ALC",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa Blanca South",
    known: "Torrevieja, Orihuela Costa · golf and beaches",
    flight: "2 h 20 · ALC",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa del Sol",
    known: "Marbella, Estepona, Ojén · luxury villas",
    flight: "2 h 40 · AGP",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa Calida",
    known: "Murcia, Mar Menor · warm water and golf",
    flight: "2 h 30 · RMU",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa de Almeria",
    known: "Mojácar, Vera · quiet coves and desert light",
    flight: "2 h 45 · LEI",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa de Valencia",
    known: "Valencia, Gandia · city beaches and paella",
    flight: "2 h 05 · VLC",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa Tropical",
    known: "Almuñécar, Salobreña · subtropical coast",
    flight: "2 h 40 · AGP",
    tz: "Europe/Madrid",
  },
  {
    c: "es",
    region: "Costa de Tenerife",
    known: "Costa Adeje · year-round spring",
    flight: "4 h 30 · TFS",
    tz: "Atlantic/Canary",
  },
  {
    c: "ae",
    region: "Dubai Marina",
    known: "Waterfront high-rise living",
    flight: "6 h 30 · DXB",
    tz: "Asia/Dubai",
  },
  {
    c: "ae",
    region: "Palm Jumeirah",
    known: "Beachfront, iconic addresses",
    flight: "6 h 30 · DXB",
    tz: "Asia/Dubai",
  },
  {
    c: "ae",
    region: "Downtown Dubai",
    known: "Burj Khalifa, city centre",
    flight: "6 h 30 · DXB",
    tz: "Asia/Dubai",
  },
  {
    c: "ae",
    region: "Dubai Hills Estate",
    known: "Villas, golf and parks",
    flight: "6 h 30 · DXB",
    tz: "Asia/Dubai",
  },
];

/** Reviewers (the quotes themselves are translated in src/i18n). */
export const testimonials = [
  { name: "Dave & Dorothy", town: "Wortegem-Petegem", quote: "" },
  { name: "Bart", town: "Erpe-Mere", quote: "" },
];

/** Homepage "Gold Estates Team" and the team page; `slug` = blog_authors.slug (author of articles and guides). Photos live in public/team; label and role text per language in i18n (team.*). */
export const team = [
  {
    id: "vanessa",
    slug: "vanessa-aerens",
    name: "Vanessa Aerens",
    market: "intl",
    photo: "/team/vanessa-aerens.jpg",
  },
  {
    id: "nicolas",
    slug: "nicolas-devriendt",
    name: "Nicolas Devriendt",
    market: "es",
    photo: "/team/nicolas-devriendt.jpg",
  },
  {
    id: "brunoVdd",
    slug: "bruno-van-den-driessche",
    name: "Bruno Van Den Driessche",
    market: "intl",
    photo: "/team/bruno-van-den-driessche.jpg",
  },
  {
    id: "brunoDt",
    slug: "bruno-de-troch",
    name: "Bruno De Troch",
    market: "marketing",
    photo: "/team/bruno-de-troch.jpg",
  },
  {
    id: "pieter",
    slug: "pieter-moyson",
    name: "Pieter Moyson",
    market: "ae",
    photo: "/team/pieter-moyson.jpg",
  },
  {
    id: "sylvia",
    slug: "sylvia-vandenberghe",
    name: "Sylvia Vandenberghe",
    market: "es",
    photo: "/team/sylvia-vandenberghe.jpg",
  },
] as const;

export const contact = {
  // Shown numbers: src/lib/phone.ts (Belgian / Dutch by visitor). This one is for structured data.
  vipPhone: "+32 460 25 68 49",
  vipPhoneHref: "tel:+32460256849",
  email: "info@gold-estates.com",
  /**
   * WhatsApp of the GOAT bot, digits with country code (Bruno, 17 Dec 2026): "plan a call" and
   * the WhatsApp cards open a chat with it; the bot books with the seller GOAT assigns.
   * Empty: the cards fall back to the seller's own WhatsApp or the phone.
   */
  botWhatsapp: "31854012041",
};

/** The company's own social profiles: footer and the "sameAs" of the company in structured data. */
export const socialProfiles = [
  { name: "Facebook", url: "https://www.facebook.com/goldestatesspain" },
  { name: "Instagram", url: "https://www.instagram.com/goldestatesspain/" },
  { name: "LinkedIn", url: "https://www.linkedin.com/company/gold-estates-investments/" },
  { name: "TikTok", url: "https://www.tiktok.com/@gold_estates" },
] as const;

/** The Google Business Profile (Google Maps: reviews). Also in the company's "sameAs". */
export const googleProfile = "https://maps.app.goo.gl/shSqLSYRcEKhd32ZA";
