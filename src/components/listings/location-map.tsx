import { useEffect, useRef, useState } from "react";
import type { StyleSpecification } from "maplibre-gl";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";

/**
 * Location map in the site's style: OpenFreeMap vector tiles (OpenStreetMap data, free for
 * commercial use, no key, no cookies) with our own calm colours and a gold pin.
 * The map code (~200 KB) only loads when the map scrolls into view.
 */

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

/** Colours per map layer: light land, soft green parks, calm blue water, white roads. */
const PAINT: Array<[RegExp, string, string]> = [
  [/^background$/, "background-color", "#f2f1ed"],
  [/^landuse_residential$/, "fill-color", "#ebe9e3"],
  [/^park$/, "fill-color", "#cfe3bf"],
  [/^landcover_wood$/, "fill-color", "#d6e7c6"],
  [/^water$/, "fill-color", "#a8cadb"],
  [/^waterway$/, "line-color", "#a8cadb"],
  [/^building$/, "fill-color", "#e1dfd8"],
  [/^highway_(minor|path)$/, "line-color", "#ffffff"],
  [/^highway_(major|motorway)(_bridge)?_inner$/, "line-color", "#ffffff"],
  [/^highway_(major|motorway)(_bridge)?_casing$/, "line-color", "#d9d5ca"],
  [/^water_name/, "text-color", "#4d7890"],
  [/^label_/, "text-color", "#3b3e43"],
  [/^highway-name/, "text-color", "#6a6d72"],
];

let styleCache: Promise<StyleSpecification> | null = null;
function loadStyle() {
  styleCache ??= fetch(STYLE_URL)
    .then((r) => r.json() as Promise<StyleSpecification>)
    .then((style) => {
      for (const layer of style.layers) {
        for (const [match, prop, color] of PAINT) {
          if (match.test(layer.id)) {
            const paint = ((layer as { paint?: Record<string, unknown> }).paint ??= {});
            paint[prop] = color;
          }
        }
      }
      return style;
    });
  return styleCache;
}

export function LocationMap({
  lat,
  lng,
  label,
  place,
}: {
  lat: number;
  lng: number;
  label: string;
  place: string;
}) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const google = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let map: import("maplibre-gl").Map | undefined;
    let cancelled = false;

    const start = async () => {
      try {
        const [maplibre, style] = await Promise.all([
          import("maplibre-gl"),
          loadStyle(),
          import("maplibre-gl/dist/maplibre-gl.css"),
        ]);
        if (cancelled) return;
        map = new maplibre.Map({
          container: el,
          style,
          center: [lng, lat],
          zoom: 13,
          minZoom: 6,
          maxZoom: 17,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        const pin = document.createElement("span");
        pin.className = "pd-map-pin";
        new maplibre.Marker({ element: pin }).setLngLat([lng, lat]).addTo(map);
        map.on("error", (e) => {
          if (!map?.loaded()) console.warn("Map:", e.error?.message);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    // Load only when the map comes into view.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void start();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      map?.remove();
    };
  }, [lat, lng]);

  return (
    <figure className={`pd-map${failed ? " is-failed" : ""}`}>
      <div className="pd-map-frame">
        <div
          ref={box}
          className="pd-map-canvas"
          role="img"
          aria-label={label}
          // Inline, because MapLibre's own stylesheet sets position: relative on the map.
          style={{ position: "absolute", inset: 0 }}
        />
        {failed && <span className="pd-map-pin pd-map-pin-static" aria-hidden="true" />}
      </div>
      <figcaption>
        {place && <span className="pd-map-place">{place}</span>}
        <a className="pd-map-open" href={google} target="_blank" rel="noopener">
          {t.detail.openMap} <Icon name="arrow" />
        </a>
      </figcaption>
    </figure>
  );
}
