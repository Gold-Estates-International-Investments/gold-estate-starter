import {
  Building2,
  Car,
  FerrisWheel,
  Flag,
  Footprints,
  GraduationCap,
  Hospital,
  Landmark,
  MapPin,
  Mountain,
  Plane,
  Sailboat,
  ShoppingBag,
  Store,
  TrainFront,
  Waves,
  type LucideIcon,
} from "lucide-react";

/** One place near a home (properties.nearby, see db/pms/011_nearby.sql). */
export interface NearbyPlace {
  kind: string;
  name: string;
  minutes: number | null;
  km: number | null;
  mode: "drive" | "walk";
}

export type NearbyLocale = "nl-be" | "nl" | "en" | "fr" | "es" | "pl" | "de";

const ICONS: Record<string, LucideIcon> = {
  airport: Plane,
  beach: Waves,
  golf: Flag,
  marina: Sailboat,
  school: GraduationCap,
  shopping: ShoppingBag,
  market: Store,
  hospital: Hospital,
  theme_park: FerrisWheel,
  sight: Landmark,
  nature: Mountain,
  town: Building2,
  train: TrainFront,
};

const KIND_LABELS: Record<string, Record<NearbyLocale, string>> = {
  airport: {
    "nl-be": "Luchthaven",
    nl: "Vliegveld",
    en: "Airport",
    fr: "Aéroport",
    es: "Aeropuerto",
    pl: "Lotnisko",
    de: "Flughafen",
  },
  beach: {
    "nl-be": "Strand",
    nl: "Strand",
    en: "Beach",
    fr: "Plage",
    es: "Playa",
    pl: "Plaża",
    de: "Strand",
  },
  golf: {
    "nl-be": "Golf",
    nl: "Golf",
    en: "Golf",
    fr: "Golf",
    es: "Golf",
    pl: "Golf",
    de: "Golf",
  },
  marina: {
    "nl-be": "Jachthaven",
    nl: "Jachthaven",
    en: "Marina",
    fr: "Port de plaisance",
    es: "Puerto deportivo",
    pl: "Marina",
    de: "Jachthafen",
  },
  school: {
    "nl-be": "School",
    nl: "School",
    en: "School",
    fr: "École",
    es: "Colegio",
    pl: "Szkoła",
    de: "Schule",
  },
  shopping: {
    "nl-be": "Shopping",
    nl: "Winkelen",
    en: "Shopping",
    fr: "Shopping",
    es: "Compras",
    pl: "Zakupy",
    de: "Einkaufen",
  },
  market: {
    "nl-be": "Markt",
    nl: "Markt",
    en: "Market",
    fr: "Marché",
    es: "Mercado",
    pl: "Targ",
    de: "Markt",
  },
  hospital: {
    "nl-be": "Ziekenhuis",
    nl: "Ziekenhuis",
    en: "Hospital",
    fr: "Hôpital",
    es: "Hospital",
    pl: "Szpital",
    de: "Krankenhaus",
  },
  theme_park: {
    "nl-be": "Pretpark",
    nl: "Pretpark",
    en: "Theme park",
    fr: "Parc d'attractions",
    es: "Parque temático",
    pl: "Park rozrywki",
    de: "Freizeitpark",
  },
  sight: {
    "nl-be": "Bezienswaardigheid",
    nl: "Bezienswaardigheid",
    en: "Sight",
    fr: "À voir",
    es: "Lugar de interés",
    pl: "Atrakcja",
    de: "Sehenswürdigkeit",
  },
  nature: {
    "nl-be": "Natuur",
    nl: "Natuur",
    en: "Nature",
    fr: "Nature",
    es: "Naturaleza",
    pl: "Przyroda",
    de: "Natur",
  },
  town: {
    "nl-be": "Centrum",
    nl: "Centrum",
    en: "Town centre",
    fr: "Centre-ville",
    es: "Centro",
    pl: "Centrum",
    de: "Zentrum",
  },
  train: {
    "nl-be": "Station",
    nl: "Station",
    en: "Station",
    fr: "Gare",
    es: "Estación",
    pl: "Dworzec",
    de: "Bahnhof",
  },
};

const MODE_LABELS: Record<"drive" | "walk", Record<NearbyLocale, string>> = {
  drive: {
    "nl-be": "met de wagen",
    nl: "met de auto",
    en: "by car",
    fr: "en voiture",
    es: "en coche",
    pl: "samochodem",
    de: "mit dem Auto",
  },
  walk: {
    "nl-be": "te voet",
    nl: "lopen",
    en: "on foot",
    fr: "à pied",
    es: "a pie",
    pl: "pieszo",
    de: "zu Fuß",
  },
};

export const NEARBY_TITLE: Record<NearbyLocale, string> = {
  "nl-be": "In de buurt",
  nl: "In de buurt",
  en: "In the area",
  fr: "À proximité",
  es: "En los alrededores",
  pl: "W okolicy",
  de: "In der Umgebung",
};

/** "25 min", "1,5 km" or "300 m", in the number style of the locale. */
function distanceText(p: NearbyPlace, locale: NearbyLocale) {
  const n = (v: number, d = 0) =>
    v.toLocaleString(locale === "nl-be" ? "nl-BE" : locale, { maximumFractionDigits: d });
  if (p.minutes != null) return `${n(p.minutes)} min`;
  if (p.km != null) return p.km < 1 ? `${n(Math.round(p.km * 1000))} m` : `${n(p.km, 1)} km`;
  return null;
}

/** Normalises whatever is stored in properties.nearby into a clean list. */
export function readNearby(value: unknown): NearbyPlace[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      kind: String(x["kind"] ?? "sight"),
      name: String(x["name"] ?? "").trim(),
      minutes: typeof x["minutes"] === "number" ? x["minutes"] : null,
      km: typeof x["km"] === "number" ? x["km"] : null,
      mode: x["mode"] === "walk" ? ("walk" as const) : ("drive" as const),
    }))
    .filter((x) => x.name);
}

/**
 * "In de buurt" block: a calm grid of places, each with an icon for the kind of place and a
 * small badge with the travel time (car or walking icon) or distance.
 */
export function NearbyBlock({
  places,
  locale = "nl-be",
  title = true,
}: {
  places: NearbyPlace[];
  locale?: NearbyLocale;
  title?: boolean;
}) {
  if (!places.length) return null;
  return (
    <section className="ge-nearby">
      {title && <h3 className="ge-nearby-title">{NEARBY_TITLE[locale]}</h3>}
      <ul className="ge-nearby-grid">
        {places.map((p, i) => {
          const Icon = ICONS[p.kind] ?? MapPin;
          const dist = distanceText(p, locale);
          const Mode = p.mode === "walk" ? Footprints : Car;
          return (
            <li key={`${p.kind}-${p.name}-${i}`} className="ge-nearby-item">
              <span className="ge-nearby-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="ge-nearby-text">
                <span className="ge-nearby-kind">{KIND_LABELS[p.kind]?.[locale] ?? p.kind}</span>
                <span className="ge-nearby-name">{p.name}</span>
              </span>
              {dist && (
                <span
                  className="ge-nearby-dist"
                  title={p.minutes != null ? MODE_LABELS[p.mode][locale] : undefined}
                >
                  {p.minutes != null && <Mode aria-hidden="true" />}
                  <span className="num">{dist}</span>
                  {p.minutes != null && (
                    <span className="sr-only"> {MODE_LABELS[p.mode][locale]}</span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The description as on the website: the "In the area" paragraph is followed directly by the
 * block with icons (no second heading). Without that heading, the block comes at the end.
 */
export function DescriptionWithNearby({
  html,
  places,
  locale = "nl-be",
  className = "ge-prose",
}: {
  html: string;
  places: NearbyPlace[];
  locale?: NearbyLocale;
  className?: string;
}) {
  const heads = [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)];
  // "In de buurt", "In de omgeving", "In the area", "Les environs", "Umgebung", …
  const AREA =
    /buurt|omgeving|area|surround|nearby|neighbou?rhood|environ|alentour|proximit|alrededor|entorno|zona|umgebung|lage|umfeld|okolic|otoczeni|w pobli/i;
  const area = heads.findIndex((m) => AREA.test(m[1]!.replace(/<[^>]+>/g, "")));
  if (area < 0 || !places.length)
    return (
      <>
        <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
        <NearbyBlock places={places} locale={locale} />
      </>
    );
  const next = heads[area + 1];
  const cut = next?.index ?? html.length;
  return (
    <>
      <div className={className} dangerouslySetInnerHTML={{ __html: html.slice(0, cut) }} />
      <NearbyBlock places={places} locale={locale} title={false} />
      {cut < html.length && (
        <div className={className} dangerouslySetInnerHTML={{ __html: html.slice(cut) }} />
      )}
    </>
  );
}
