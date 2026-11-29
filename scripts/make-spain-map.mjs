#!/usr/bin/env node
/**
 * The map of the Spanish coast for the Marktbarometer Spanje (landing page and PDF), drawn from
 * Natural Earth data (world-atlas, 1:10m) into public/assets/maps/spain-coast.svg. Six panels:
 * an overview (the four costas in gold, the Canary Islands) and a close-up of each costa and of
 * Tenerife, with every place of src/data/spain-coast.json named in the sea; our office in
 * La Vila Joiosa and our project Iconic in Callao Salvaje (Costa Adeje) stand out.
 * Needs three packages that are not part of the site (install them anywhere, then point to them):
 *   npm i --prefix /tmp/mapdeps d3-geo@3.1.1 topojson-client@3.1.0 world-atlas@2.0.2
 *   MAP_DEPS=/tmp/mapdeps node scripts/make-spain-map.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const deps = process.env.MAP_DEPS;
if (!deps)
  throw new Error("Set MAP_DEPS to the folder with d3-geo, topojson-client and world-atlas.");
const require = createRequire(join(deps, "package.json"));
const { geoMercator, geoPath } = require("d3-geo");
const { feature } = require("topojson-client");
const world = require("world-atlas/countries-10m.json");
const data = JSON.parse(readFileSync(join(root, "src/data/spain-coast.json"), "utf8"));

const GOLD = "#b6a46e";
const GOLD_DEEP = "#8a7845";
const INK = "#111214";
const INK3 = "#6a6d72";
const SEA = "#f4f2ec";
const SPAIN = "#e6e0d0";
const OTHER = "#ece8de";
const EDGE = "#cfc7b2";
const FONT = "'Open Sans', Arial, Helvetica, sans-serif";
const f = (n) => n.toFixed(1);
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const countries = feature(world, world.objects.countries).features;
const spain = countries.find((c) => c.id === "724");
const others = countries.filter((c) => ["620", "504", "250", "020", "012", "292"].includes(c.id));
const polys = spain.geometry.coordinates;
const rings = polys.flat();
const boxFeature = ([[a, b], [c, d]]) => ({
  type: "Feature",
  geometry: {
    type: "MultiPoint",
    coordinates: [
      [a, b],
      [c, d],
    ],
  },
});

/** The coast of Spain inside a box, as SVG path data in a projection. */
function coastIn(box, P) {
  const [[lo0, la0], [lo1, la1]] = box;
  const parts = [];
  for (const ring of rings) {
    let cur = [];
    for (const [lo, la] of ring) {
      if (lo >= lo0 && lo <= lo1 && la >= la0 && la <= la1) cur.push(P([lo, la]));
      else if (cur.length) {
        parts.push(cur);
        cur = [];
      }
    }
    if (cur.length) parts.push(cur);
  }
  return parts
    .filter((p) => p.length > 1)
    .map((p) => `M${p.map(([x, y]) => `${f(x)},${f(y)}`).join(" L")}`)
    .join(" ");
}

const W = 1600;
const H = 1180;
const G = 24;
const PW = Math.floor((W - 4 * G) / 3);
const PH = Math.floor((H - 3 * G - 20) / 2);
const out = [];
let clipN = 0;

function dot([x, y], kind) {
  if (kind === "office")
    return `<circle cx="${f(x)}" cy="${f(y)}" r="8" fill="${INK}" stroke="${GOLD}" stroke-width="3"/>`;
  if (kind === "project")
    return `<g transform="translate(${f(x)},${f(y)})"><circle r="12" fill="${GOLD}" opacity=".35"/><path d="M0,-8 L2.4,-2.5 L8,-2.5 L3.6,1 L5.2,7 L0,3.6 L-5.2,7 L-3.6,1 L-8,-2.5 L-2.4,-2.5 Z" fill="${GOLD_DEEP}" stroke="#fff" stroke-width="1"/></g>`;
  return `<circle cx="${f(x)}" cy="${f(y)}" r="4.5" fill="${INK}" stroke="#fff" stroke-width="1.8"/>`;
}

/** One panel: frame, title, land, gold coast, places with names on the sea side. */
function panel([px, py], title, sub, box, places, side, opts = {}) {
  const id = `c${clipN++}`;
  const top = 62;
  const labelW = side === "right" ? (opts.labelW ?? 190) : 0;
  const labelH = side === "bottom" ? 100 : 0;
  const proj = geoMercator().fitExtent(
    [
      [px + 16, py + top],
      [px + PW - 16 - labelW, py + PH - 16 - labelH],
    ],
    boxFeature(box),
  );
  const path = geoPath(proj);
  out.push(
    `<clipPath id="${id}"><rect x="${px}" y="${py}" width="${PW}" height="${PH}"/></clipPath>`,
  );
  out.push(
    `<rect x="${px}" y="${py}" width="${PW}" height="${PH}" fill="${SEA}" stroke="${EDGE}"/>`,
  );
  out.push(`<g clip-path="url(#${id})">`);
  out.push(
    `<rect x="${px}" y="${py}" width="${PW}" height="${PH}" fill="url(#waves)" opacity=".6"/>`,
  );
  for (const c of others)
    out.push(`<path d="${path(c)}" fill="${OTHER}" stroke="${EDGE}" stroke-width="1"/>`);
  out.push(`<path d="${path(spain)}" fill="${SPAIN}" stroke="${EDGE}" stroke-width="1.2"/>`);
  if (opts.gold !== false)
    out.push(
      `<path d="${coastIn(opts.goldBox ?? box, proj)}" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`,
    );
  if (opts.extra) opts.extra(proj);
  const pts = places.map(([name, lat, lon, kind]) => ({ name, kind, xy: proj([lon, lat]) }));
  if (side === "right" && pts.length) {
    // A column of names on the right, top to bottom in the order of the coast.
    const colX = px + PW - labelW - 2;
    const sorted = [...pts].sort((a, b) => a.xy[1] - b.xy[1]);
    const lines = sorted.map((p) => (p.kind === "project" ? 2 : 1));
    const need = lines.reduce((t, n) => t + n * 21 + 2, 0);
    let y = Math.max(py + top + 6, Math.min(sorted[0].xy[1], py + PH - 20 - need));
    sorted.forEach((p, i) => {
      const ly = Math.max(y, p.xy[1] - (lines[i] - 1) * 10);
      y = ly + lines[i] * 21 + 2;
      out.push(
        `<path d="M${f(p.xy[0])},${f(p.xy[1])} C${f(p.xy[0] + 24)},${f(p.xy[1])} ${f(colX - 30)},${f(ly)} ${f(colX - 6)},${f(ly)}" stroke="${GOLD_DEEP}" stroke-width=".9" fill="none" opacity=".6"/>`,
      );
      if (p.kind === "project") {
        const [a, b] = p.name.split(" · ");
        out.push(
          `<text x="${f(colX)}" y="${f(ly + 5)}" font-size="16" font-weight="700" fill="${GOLD_DEEP}">${esc(a)}</text>`,
        );
        out.push(
          `<text x="${f(colX)}" y="${f(ly + 25)}" font-size="12.5" fill="${INK}">${esc(b)}</text>`,
        );
      } else
        out.push(
          `<text x="${f(colX)}" y="${f(ly + 5)}" font-size="15" fill="${INK}"${p.kind === "office" ? ' font-weight="700"' : ""}>${esc(p.name)}</text>`,
        );
    });
  } else if (side === "bottom" && pts.length) {
    // Rows of names under the coast, east to west, without overlap.
    const sorted = [...pts].sort((a, b) => b.xy[0] - a.xy[0]);
    const ends = [9999, 9999, 9999, 9999];
    const base = py + PH - labelH + 6;
    sorted.forEach((p, i) => {
      const row = i % 4;
      const w = p.name.length * 7.6 + 14;
      const cx = Math.max(px + 10 + w / 2, Math.min(p.xy[0], ends[row] - w / 2));
      ends[row] = cx - w / 2;
      const ly = base + row * 22;
      out.push(
        `<path d="M${f(p.xy[0])},${f(p.xy[1])} L${f(cx)},${f(ly - 14)}" stroke="${GOLD_DEEP}" stroke-width=".9" fill="none" opacity=".6"/>`,
      );
      out.push(
        `<text x="${f(cx)}" y="${f(ly)}" font-size="14" text-anchor="middle" fill="${INK}">${esc(p.name)}</text>`,
      );
    });
  }
  for (const p of pts) out.push(dot(p.xy, p.kind));
  out.push(`</g>`);
  out.push(
    `<text x="${px + 20}" y="${py + 32}" font-size="15" font-weight="700" letter-spacing="3" fill="${GOLD_DEEP}">${esc(title.toUpperCase())}</text>`,
  );
  if (sub)
    out.push(
      `<text x="${px + 20}" y="${py + 51}" font-size="12.5" fill="${INK3}">${esc(sub)}</text>`,
    );
}

out.push(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">`,
);
out.push(
  `<defs><pattern id="waves" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 7 Q3.5 4 7 7 T14 7" fill="none" stroke="#e7e3d8" stroke-width=".8"/></pattern></defs>`,
);
out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);

const cell = (i) => [G + (i % 3) * (PW + G), G + Math.floor(i / 3) * (PH + G)];
const [cb, cc, ca, cs] = data.costas;
const total = data.costas.reduce((t, c) => t + c.places.length, 0) + data.tenerife.places.length;

// 1. Overview: the four costas in gold with their names, our office, the Canary Islands.
panel(
  cell(0),
  "Overzicht",
  `${total} plaatsen langs de Spaanse kust en op Tenerife`,
  [
    [-5.6, 35.95],
    [0.6, 39.3],
  ],
  [],
  "none",
  {
    gold: false,
    extra: (proj) => {
      for (const c of data.costas)
        out.push(
          `<path d="${coastIn(c.box, proj)}" fill="none" stroke="${GOLD}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
      const tag = (name, lon, lat, anchor) => {
        const [x, y] = proj([lon, lat]);
        out.push(
          `<text x="${f(x)}" y="${f(y)}" font-size="12.5" font-weight="700" letter-spacing="1.5" text-anchor="${anchor}" fill="${GOLD_DEEP}">${esc(name.toUpperCase())}</text>`,
        );
      };
      tag("Costa Blanca", -0.95, 38.75, "end");
      tag("Costa Cálida", -1.45, 37.98, "end");
      tag("Costa de Almería", -2.45, 37.45, "middle");
      tag("Costa del Sol", -4.55, 36.98, "middle");
      out.push(dot(proj([-0.233, 38.508]), "office"));
      const [sx, sy] = proj([-4.4, 38.55]);
      out.push(
        `<text x="${f(sx)}" y="${f(sy)}" font-size="18" letter-spacing="10" fill="#b3ab95">SPANJE</text>`,
      );
      const [zx, zy] = proj([-0.9, 36.55]);
      out.push(
        `<text x="${f(zx)}" y="${f(zy)}" font-size="14" font-style="italic" fill="#aaa48f" text-anchor="middle">Middellandse Zee</text>`,
      );
      const [px, py] = cell(0);
      const iw = 170;
      const ih = 96;
      const ix = px + PW - iw - 16;
      const iy = py + PH - ih - 16;
      const cp = geoMercator().fitExtent(
        [
          [ix + 8, iy + 24],
          [ix + iw - 8, iy + ih - 8],
        ],
        boxFeature([
          [-18.2, 27.6],
          [-13.35, 29.45],
        ]),
      );
      const cpath = geoPath(cp);
      out.push(
        `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${SEA}" stroke="${EDGE}"/>`,
      );
      out.push(
        `<text x="${ix + 8}" y="${iy + 16}" font-size="10" font-weight="700" letter-spacing="1.5" fill="${GOLD_DEEP}">CANARISCHE EILANDEN</text>`,
      );
      for (const poly of polys.filter((p) => p[0].every(([lo, la]) => lo < -13 && la < 30))) {
        const tf = poly[0].some(
          ([lo, la]) => Math.abs(lo + 16.6) < 0.5 && Math.abs(la - 28.27) < 0.35,
        );
        out.push(
          `<path d="${cpath({ type: "Feature", geometry: { type: "Polygon", coordinates: poly } })}" fill="${tf ? GOLD : SPAIN}" stroke="${tf ? GOLD_DEEP : EDGE}" stroke-width=".8"/>`,
        );
      }
    },
  },
);
// 2-5. The costas, each with all its places.
panel(cell(1), cb.name, "Van Dénia tot Pilar de la Horadada", cb.box, cb.places, "right");
panel(cell(2), cc.name, "Murcia: van de Mar Menor tot Águilas", cc.box, cc.places, "right");
panel(cell(3), ca.name, "Van Vera tot Roquetas de Mar", ca.box, ca.places, "right");
panel(cell(4), cs.name, "Van Nerja tot Sotogrande", cs.box, cs.places, "bottom");
// 6. Tenerife, with our project Iconic.
panel(
  cell(5),
  "Tenerife",
  "Canarische Eilanden",
  data.tenerife.box,
  data.tenerife.places,
  "right",
  {
    labelW: 200,
    goldBox: [
      [-16.86, 27.98],
      [-16.55, 28.2],
    ],
  },
);
// Legend.
out.push(
  `<g transform="translate(${W - 690},${H - 14})" font-size="13" fill="${INK3}"><circle cx="0" cy="-5" r="7" fill="${INK}" stroke="${GOLD}" stroke-width="2.5"/><text x="14" y="0">Kantoor Gold Estates, La Vila Joiosa</text><path d="M262,-13 L264.4,-7.5 L270,-7.5 L265.6,-4 L267.2,2 L262,-1.4 L256.8,2 L258.4,-4 L254,-7.5 L259.6,-7.5 Z" fill="${GOLD_DEEP}"/><text x="278" y="0">Project Iconic, Callao Salvaje</text><path d="M480,-5 L510,-5" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/><text x="518" y="0">Kust in de barometer</text></g>`,
);
out.push("</svg>");

mkdirSync(join(root, "public/assets/maps"), { recursive: true });
writeFileSync(join(root, "public/assets/maps/spain-coast.svg"), out.join("\n") + "\n");
console.log("public/assets/maps/spain-coast.svg");
