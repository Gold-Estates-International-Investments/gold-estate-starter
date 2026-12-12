/**
 * "Nearby": where to stay, eat and what to visit around a home (db/pms/096). A neutral guide:
 * name, kind, distance and a link to the place's own site (or our page about it). No photos.
 */
import { useQuery } from "@tanstack/react-query";
import { getPlacesNear, type NearPlace } from "@/lib/places-near.functions";
import { partnerPath } from "@/lib/partner-paths";
import type { Locale } from "@/i18n/locales";

type Words = { title: string; types: Record<string, string> };
const EN: Words = {
  title: "Nearby: stay, eat, visit",
  types: {
    hotel: "Hotel",
    restaurant: "Restaurant",
    attractie: "To visit",
    museum: "Museum",
    park: "Park",
    golf: "Golf",
    strandclub: "Beach club",
    overig: "Place",
  },
};
const W: Partial<Record<string, Words>> = {
  en: EN,
  nl: {
    title: "In de buurt: logeren, eten, bezoeken",
    types: {
      hotel: "Hotel",
      restaurant: "Restaurant",
      attractie: "Bezienswaardigheid",
      museum: "Museum",
      park: "Park",
      golf: "Golf",
      strandclub: "Strandclub",
      overig: "Adres",
    },
  },
  fr: {
    title: "À proximité : dormir, manger, visiter",
    types: {
      hotel: "Hôtel",
      restaurant: "Restaurant",
      attractie: "À visiter",
      museum: "Musée",
      park: "Parc",
      golf: "Golf",
      strandclub: "Club de plage",
      overig: "Adresse",
    },
  },
  es: {
    title: "Cerca: alojarse, comer, visitar",
    types: {
      hotel: "Hotel",
      restaurant: "Restaurante",
      attractie: "Para visitar",
      museum: "Museo",
      park: "Parque",
      golf: "Golf",
      strandclub: "Club de playa",
      overig: "Lugar",
    },
  },
  de: {
    title: "In der Nähe: übernachten, essen, besuchen",
    types: {
      hotel: "Hotel",
      restaurant: "Restaurant",
      attractie: "Sehenswürdigkeit",
      museum: "Museum",
      park: "Park",
      golf: "Golf",
      strandclub: "Beachclub",
      overig: "Ort",
    },
  },
  pl: {
    title: "W pobliżu: nocleg, jedzenie, zwiedzanie",
    types: {
      hotel: "Hotel",
      restaurant: "Restauracja",
      attractie: "Do zwiedzenia",
      museum: "Muzeum",
      park: "Park",
      golf: "Golf",
      strandclub: "Klub plażowy",
      overig: "Miejsce",
    },
  },
};

const fmtKm = (km: number, code: string) =>
  `${km.toLocaleString(code.startsWith("en") ? "en-GB" : code, { maximumFractionDigits: 1 })} km`;

export function PlacesNear({ lat, lng, locale }: { lat: number; lng: number; locale: Locale }) {
  const lang = locale.split("-")[0] ?? "en";
  const w = W[lang] ?? EN;
  const q = useQuery({
    queryKey: ["places-near", lat, lng],
    queryFn: () => getPlacesNear({ data: { lat, lng } }),
    staleTime: 3600e3,
  });
  const places: NearPlace[] = q.data ?? [];
  if (!places.length) return null;
  return (
    <section className="pd-location pd-near">
      <h2 className="label">{w.title}</h2>
      <ul>
        {places.map((p) => {
          const own = p.slug ? partnerPath(locale, p.slug) : null;
          return (
            <li key={`${p.name}-${p.km}`}>
              <span className="pd-near-type">
                {w.types[p.place_type ?? "overig"] ?? w.types["overig"]}
              </span>
              {own ? (
                <a href={own}>{p.name}</a>
              ) : (
                <a href={p.url} target="_blank" rel="noopener nofollow">
                  {p.name}
                </a>
              )}
              <span className="pd-near-km num">{fmtKm(p.km, locale)}</span>
            </li>
          );
        })}
      </ul>
      <p className="pd-near-src">© OpenStreetMap</p>
    </section>
  );
}
