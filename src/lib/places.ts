/**
 * Town and zone names in a search ("Villajoyosa", "Callao Salvaje", "La Vila Joiosa"): every
 * place in the database (db/pms/057 site_places) is recognised, before property types, so
 * "Villa" in "Villajoyosa" is never read as "villa". Pure functions, used by
 * src/lib/places.server.ts and the tests in scripts/seo-check.
 */
export interface PlaceRow {
  name: string;
  kind: string;
  country_code: string;
  region: string | null;
  town: string | null;
  available: number;
  lat: number | null;
  lng: number | null;
}

export interface Place {
  /** Name to show: the spelling with the most homes. */
  label: string;
  country: "es" | "ae";
  region: string | null;
  /** Exact town/zone names in the database for this place (all spellings). */
  names: string[];
  available: number;
  lat: number | null;
  lng: number | null;
  town: boolean;
}

export interface PlaceIndex {
  places: Place[];
  /** Normalised spelling → place. */
  byKey: Map<string, Place[]>;
  /** Longest spelling first, for matching inside a sentence. */
  keys: string[];
}

/** "La Vila Joiosa" → "la vila joiosa"; accents, dashes and slashes go. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const ARTICLE = /^(la|el|els|les|l|los|las|es|sa|s)\s+/;
// Words that are a whole area or the country, not one town: the region search handles them.
// Also zone names that are ordinary words or office codes ("Centro", "Puerto", "Sector 3").
const TOO_WIDE =
  /^(costa( .*)?|spain|espana|dubai|uae|united arab emirates|campo|centro|center|centre|canceled|pueblo|puerto|playa|beach|golf|urbanizaciones|country club|starfish|\d+|(sector|pau|poligono|urb) ?\d*)$/;

/**
 * Names in the feeds that belong to one place: other spellings, English translations from
 * the feeds ("Tower of the Sea"), and the name to show. Key and value as typed; matched
 * without accents or capitals.
 */
export const PLACE_ALIASES: Record<string, string> = {
  "Alfas del Pi": "Alfaz del Pi",
  "Jávea Xàbia": "Jávea",
  "Jávea/Xàbia": "Jávea",
  Xàbia: "Jávea",
  "Port of Mazarrón": "Puerto de Mazarrón",
  "Puerto de Mazarron": "Puerto de Mazarrón",
  "The Marina": "La Marina",
  "Tower of the Sea": "Torre del Mar",
  "The Mijas Lagoons": "Las Lagunas de Mijas",
  Moraira_Teulada: "Moraira",
  "Pilar de La Horadada": "Pilar de la Horadada",
  "Alhama De Murcia": "Alhama de Murcia",
  "Santiago De La Ribera": "Santiago de la Ribera",
  "La Linea De La Concepcion": "La Línea de la Concepción",
  Ojen: "Ojén",
  "Caleta de Velez": "Caleta de Vélez",
  Pulpi: "Pulpí",
  Benejuzar: "Benejúzar",
  Benijofar: "Benijófar",
  "Los Alcazares": "Los Alcázares",
  Denia: "Dénia",
  // Dubai communities
  "Jumeirah Lakes Towers": "Jumeirah Lake Towers (JLT)",
  "Maritime city": "Dubai Maritime City",
  "Dubai Hills": "Dubai Hills Estate",
  "Ras Al Khor Ind. First": "Ras Al Khor Industrial First",
};
/** Names in the data that are no place on the coast (feed errors): never a page of their own. */
export const NOT_A_PLACE = new Set(["istanbul"]);
const ALIAS_BY_KEY = new Map(Object.entries(PLACE_ALIASES).map(([k, v]) => [norm(k), v]));

/** Ways a name is typed: "La Villajoyosa / Vila Joiosa" → villajoyosa, vila joiosa, ... */
export function spellings(name: string): string[] {
  // The shown name of an alias joins the same place ("Tower of the Sea" ↔ "Torre del Mar").
  const alias = ALIAS_BY_KEY.get(norm(name));
  const own = plainSpellings(name);
  return alias ? [...new Set([...own, ...plainSpellings(alias)])] : own;
}

function plainSpellings(name: string): string[] {
  const out = new Set<string>();
  for (const part of [name, ...name.split(/[/_(),]| - /)]) {
    const n = norm(part);
    if (n.length < 4) continue;
    out.add(n);
    const bare = n.replace(ARTICLE, "");
    if (bare !== n && bare.length >= 7) out.add(bare);
    // "Jávea Xàbia": the two names on their own as well.
  }
  return [...out];
}

/**
 * Well-known places without homes in the database: searched as "nothing here, but nearby"
 * (their own position, the homes come from the nearest towns that have some).
 */
export const EXTRA_PLACES: PlaceRow[] = [
  ["Villamartín", "Costa Blanca South", 37.9425, -0.7655],
  ["Cabo Roig", "Costa Blanca South", 37.9135, -0.7225],
  ["Dehesa de Campoamor", "Costa Blanca South", 37.9005, -0.7505],
  ["Lo Romero", "Costa Blanca South", 37.8685, -0.8285],
  ["Villena", "Costa Blanca North", 38.6355, -0.8655],
  ["Sax", "Costa Blanca North", 38.5395, -0.8175],
  ["Elda", "Costa Blanca North", 38.4775, -0.7915],
  ["Petrer", "Costa Blanca North", 38.4835, -0.7725],
  ["Xixona", "Costa Blanca North", 38.5405, -0.5075],
  ["Busot", "Costa Blanca North", 38.4835, -0.4185],
  ["Aigues", "Costa Blanca North", 38.5005, -0.3625],
  ["Orxeta", "Costa Blanca North", 38.5615, -0.2615],
  ["Sella", "Costa Blanca North", 38.6085, -0.2725],
  ["Gata de Gorgos", "Costa Blanca North", 38.7745, 0.0855],
  ["Pedreguer", "Costa Blanca North", 38.7935, 0.0335],
  ["Ondara", "Costa Blanca North", 38.8275, 0.0175],
  ["Villaricos", "Costa de Almeria", 37.2495, -1.7745],
  ["Cuevas del Almanzora", "Costa de Almeria", 37.2965, -1.8805],
  ["Garrucha", "Costa de Almeria", 37.1805, -1.8215],
  ["San Juan de los Terreros", "Costa de Almeria", 37.3575, -1.6745],
  ["Villanueva de la Concepción", "Costa del Sol", 36.9325, -4.5325],
].map(([name, region, lat, lng]) => ({
  name: name as string,
  kind: "town",
  country_code: "es",
  region: region as string,
  town: name as string,
  available: 0,
  lat: lat as number,
  lng: lng as number,
}));

export function buildIndex(dbRows: PlaceRow[]): PlaceIndex {
  // The database wins: an extra place that has homes after all is just a database place.
  const known = new Set(dbRows.flatMap((r) => spellings(r.name)));
  const rows = [
    ...dbRows,
    ...EXTRA_PLACES.filter((x) => !spellings(x.name).some((k) => known.has(k))),
  ];
  // Spellings that share a key are one place (e.g. "Villajoyosa" and "La Villajoyosa / Vila
  // Joiosa"), per country.
  const parent = new Map<number, number>();
  const find = (i: number): number => {
    let r = i;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(i, r);
    return r;
  };
  rows.forEach((_, i) => parent.set(i, i));
  const firstFor = new Map<string, number>();
  const keysOf = rows.map((r) => spellings(r.name).filter((k) => !TOO_WIDE.test(k)));
  keysOf.forEach((keys, i) => {
    for (const k of keys) {
      const id = `${rows[i]!.country_code}|${k}`;
      const j = firstFor.get(id);
      if (j === undefined) firstFor.set(id, i);
      else parent.set(find(i), find(j));
    }
  });
  const groups = new Map<number, number[]>();
  rows.forEach((_, i) => {
    const g = find(i);
    groups.set(g, [...(groups.get(g) ?? []), i]);
  });
  const places: Place[] = [];
  const byKey = new Map<string, Place[]>();
  for (const members of groups.values()) {
    const rs = members.map((i) => rows[i]!);
    const keys = new Set(members.flatMap((i) => keysOf[i]!));
    if (!keys.size) continue;
    const top = [...rs].sort((a, b) => Number(b.available) - Number(a.available))[0]!;
    const located = rs.filter((r) => r.lat != null && r.lng != null);
    const aliasLabel = rs.map((r) => ALIAS_BY_KEY.get(norm(r.name))).find(Boolean);
    const p: Place = {
      // The shown name of an alias, else the plain spelling with the most homes ("Villajoyosa"
      // over "La Villajoyosa / Vila Joiosa").
      label:
        aliasLabel ??
        rs
          .filter((r) => !/[/_]/.test(r.name))
          .sort((a, b) => Number(b.available) - Number(a.available))[0]?.name ??
        top.name,
      country: top.country_code === "ae" ? "ae" : "es",
      region: top.region,
      names: [...new Set(rs.map((r) => r.name))],
      available: rs.reduce((s, r) => s + Number(r.available), 0),
      lat: located.length ? located.reduce((s, r) => s + r.lat!, 0) / located.length : null,
      lng: located.length ? located.reduce((s, r) => s + r.lng!, 0) / located.length : null,
      town: rs.some((r) => r.kind === "town"),
    };
    places.push(p);
    for (const k of keys) byKey.set(k, [...(byKey.get(k) ?? []), p]);
  }
  const keys = [...byKey.keys()].sort((a, b) => b.length - a.length);
  return { places, byKey, keys };
}

export interface PlaceMatch {
  place: Place;
  /** The search text without the place name (to read type, bedrooms ... from). */
  rest: string;
}

/** The place named in a search, the longest name first; the country of the search breaks ties. */
export function findPlace(
  index: PlaceIndex,
  text: string,
  country?: "es" | "ae",
): PlaceMatch | null {
  const t = ` ${norm(text)} `;
  for (const k of index.keys) {
    const at = t.indexOf(` ${k} `);
    if (at < 0) continue;
    const options = index.byKey.get(k)!;
    const place =
      options.find((p) => p.country === country && p.town) ??
      options.find((p) => p.country === country) ??
      [...options].sort((a, b) => Number(b.town) - Number(a.town) || b.available - a.available)[0]!;
    const rest = `${t.slice(0, at)} ${t.slice(at + k.length + 2)}`.replace(/\s+/g, " ").trim();
    return { place, rest };
  }
  return null;
}

const km = (a: Place, b: Place) => {
  const r = Math.PI / 180;
  const x = (b.lng! - a.lng!) * r * Math.cos(((a.lat! + b.lat!) / 2) * r);
  const y = (b.lat! - a.lat!) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

/**
 * The nearest towns with homes for sale (within 40 km), enough for a full row of results;
 * without coordinates: the biggest towns of the same region.
 */
export function nearbyPlaces(index: PlaceIndex, place: Place, want = 12): Place[] {
  const others = index.places.filter(
    (p) =>
      p !== place &&
      p.available > 0 &&
      p.country === place.country &&
      // Spain: towns; Dubai has one town, so its zones.
      (place.country === "ae" || p.town),
  );
  let list: Place[];
  if (place.lat != null && place.lng != null) {
    list = others
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => ({ p, d: km(place, p) }))
      .filter((x) => x.d <= 40)
      .sort((a, b) => a.d - b.d)
      .map((x) => x.p);
  } else {
    list = others
      .filter((p) => place.region && p.region === place.region)
      .sort((a, b) => b.available - a.available);
  }
  const out: Place[] = [];
  let homes = 0;
  for (const p of list) {
    if (out.length >= 6 || (homes >= want && out.length >= 2)) break;
    out.push(p);
    homes += p.available;
  }
  return out;
}
