#!/usr/bin/env node
/**
 * The map of the Spanish coast for the Marktbarometer Spanje (landing page and PDF), drawn from
 * Natural Earth data (world-atlas, 1:10m) into public/assets/maps/spain-coast.svg:
 * Spain with Portugal and North Africa around it, the four costas in gold along the coast, the
 * places of src/data/spain-coast.json with their names in the sea, our office in La Vila Joiosa,
 * and the Canary Islands in a frame with Tenerife highlighted.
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
const d = JSON.parse(readFileSync(join(root, "src/data/spain-coast.json"), "utf8"));

const W = 1200;
const H = 820;
const GOLD = "#b6a46e";
const GOLD_DEEP = "#9a8752";
const INK = "#111214";
const INK3 = "#6a6d72";
const SEA = "#f4f2ec";
const SPAIN = "#e6e0d0";
const OTHER = "#ece8de";
const EDGE = "#cfc7b2";
const f = (n) => n.toFixed(1);
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const countries = feature(world, world.objects.countries).features;
const spain = countries.find((c) => c.id === "724");
const neighbours = countries.filter((c) =>
  ["620", "504", "250", "020", "012", "292"].includes(c.id),
);

// Main map: the south-east of the Iberian peninsula.
const box = {
  type: "Feature",
  geometry: {
    type: "MultiPoint",
    coordinates: [
      [-5.9, 35.75],
      [1.35, 39.55],
    ],
  },
};
const proj = geoMercator().fitExtent(
  [
    [0, 0],
    [W, H],
  ],
  box,
);
const path = geoPath(proj);
const P = (lon, lat) => proj([lon, lat]);

// Spain's coast: every ring of its polygons; the parts inside a costa's box are drawn in gold.
const polys =
  spain.geometry.type === "MultiPolygon"
    ? spain.geometry.coordinates
    : [spain.geometry.coordinates];
const rings = polys.flat();
const costas = [
  { name: "Costa Blanca", lon: [-0.9, 0.3], lat: [37.84, 38.95] },
  { name: "Costa Cálida", lon: [-1.66, -0.75], lat: [37.3, 37.86] },
  { name: "Costa de Almería", lon: [-2.86, -1.62], lat: [36.6, 37.45] },
  { name: "Costa del Sol", lon: [-5.35, -3.9], lat: [36.25, 36.8] },
];
function coastIn(c) {
  const parts = [];
  for (const ring of rings) {
    let cur = [];
    for (const [lo, la] of ring) {
      const inside = lo >= c.lon[0] && lo <= c.lon[1] && la >= c.lat[0] && la <= c.lat[1];
      if (inside) cur.push(P(lo, la));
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

const out = [];
out.push(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Open Sans', Arial, Helvetica, sans-serif">`,
);
out.push(`<defs><clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath>
<pattern id="waves" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 7 Q3.5 4 7 7 T14 7" fill="none" stroke="#e7e3d8" stroke-width=".8"/></pattern></defs>`);
out.push(
  `<rect width="${W}" height="${H}" fill="${SEA}"/><rect width="${W}" height="${H}" fill="url(#waves)" opacity=".55"/>`,
);
out.push(`<g clip-path="url(#frame)">`);
for (const c of neighbours)
  out.push(`<path d="${path(c)}" fill="${OTHER}" stroke="${EDGE}" stroke-width="1"/>`);
out.push(`<path d="${path(spain)}" fill="${SPAIN}" stroke="${EDGE}" stroke-width="1.2"/>`);
for (const c of costas)
  out.push(
    `<path d="${coastIn(c)}" fill="none" stroke="${GOLD}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`,
  );
out.push(`</g>`);

// Country and sea names.
const [sx, sy] = P(-4.6, 38.45);
out.push(
  `<text x="${f(sx)}" y="${f(sy)}" font-size="22" letter-spacing="12" fill="#b3ab95">SPANJE</text>`,
);
const [mx, my] = P(-4.9, 35.92);
out.push(
  `<text x="${f(mx)}" y="${f(my)}" font-size="13" letter-spacing="4" fill="#bdb6a3">MAROKKO</text>`,
);
const [zx, zy] = P(-0.1, 37.05);
out.push(
  `<text x="${f(zx)}" y="${f(zy)}" font-size="16" font-style="italic" fill="#aaa48f" text-anchor="middle">Middellandse Zee</text>`,
);

// Places: east coast names in a column in the sea, south coast names in two rows under the coast.
const east = d.places.filter((p) => p.lon > -1.5).sort((a, b) => b.lat - a.lat);
const south = d.places.filter((p) => p.lon <= -1.5).sort((a, b) => b.lon - a.lon);
const colX = P(0.62, 38)[0];
let lastY = -99;
const dots = [];
for (const p of east) {
  const [px, py] = P(p.lon, p.lat);
  const ly = Math.max(py, lastY + 24);
  lastY = ly;
  out.push(
    `<path d="M${f(px)},${f(py)} C${f(px + 30)},${f(py)} ${f(colX - 40)},${f(ly)} ${f(colX - 8)},${f(ly)}" stroke="${GOLD_DEEP}" stroke-width=".9" fill="none" opacity=".7"/>`,
  );
  out.push(
    `<text x="${f(colX)}" y="${f(ly + 5)}" font-size="16" fill="${INK}"${p.office ? ' font-weight="700"' : ""}>${esc(p.name)}</text>`,
  );
  dots.push({ px, py, office: p.office });
}
const rowEnd = [9999, 9999];
south.forEach((p, i) => {
  const row = i % 2;
  const [px, py] = P(p.lon, p.lat);
  const width = p.name.length * 8.6 + 18;
  const cx = Math.max(width / 2 + 10, Math.min(px, rowEnd[row] - width / 2));
  rowEnd[row] = cx - width / 2;
  const ly = P(0, 36.22)[1] + row * 26;
  out.push(
    `<path d="M${f(px)},${f(py)} L${f(cx)},${f(ly - 16)}" stroke="${GOLD_DEEP}" stroke-width=".9" fill="none" opacity=".7"/>`,
  );
  out.push(
    `<text x="${f(cx)}" y="${f(ly)}" font-size="16" text-anchor="middle" fill="${INK}">${esc(p.name)}</text>`,
  );
  dots.push({ px, py });
});
for (const t of dots)
  out.push(
    t.office
      ? `<circle cx="${f(t.px)}" cy="${f(t.py)}" r="9" fill="${INK}" stroke="${GOLD}" stroke-width="3"/>`
      : `<circle cx="${f(t.px)}" cy="${f(t.py)}" r="5" fill="${INK}" stroke="#fff" stroke-width="2"/>`,
  );

// Costa names, in gold, inland next to their coast.
const tags = {
  "Costa Blanca": [-1.55, 38.62, "end"],
  "Costa Cálida": [-1.95, 37.95, "end"],
  "Costa de Almería": [-2.35, 37.32, "middle"],
  "Costa del Sol": [-4.75, 36.98, "middle"],
};
for (const [name, [lo, la, anchor]] of Object.entries(tags)) {
  const [x, y] = P(lo, la);
  out.push(
    `<text x="${f(x)}" y="${f(y)}" font-size="15" font-weight="700" letter-spacing="3" text-anchor="${anchor}" fill="${GOLD_DEEP}">${esc(name.toUpperCase())}</text>`,
  );
}

// The Canary Islands in a frame, Tenerife highlighted.
const iw = 330;
const ih = 190;
const ix = 28;
const iy = 28;
const canBox = {
  type: "Feature",
  geometry: {
    type: "MultiPoint",
    coordinates: [
      [-18.2, 27.6],
      [-13.35, 29.45],
    ],
  },
};
const cproj = geoMercator().fitExtent(
  [
    [ix + 14, iy + 34],
    [ix + iw - 14, iy + ih - 14],
  ],
  canBox,
);
const cpath = geoPath(cproj);
const canaries = polys
  .filter((poly) => poly[0].every(([lo, la]) => lo < -13 && la < 30))
  .map((poly) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: poly } }));
const isTenerife = (fe) =>
  fe.geometry.coordinates[0].some(
    ([lo, la]) => Math.abs(lo + 16.6) < 0.5 && Math.abs(la - 28.27) < 0.35,
  );
out.push(`<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${SEA}" stroke="${EDGE}"/>`);
out.push(
  `<text x="${ix + 16}" y="${iy + 24}" font-size="13" font-weight="700" letter-spacing="3" fill="${GOLD_DEEP}">CANARISCHE EILANDEN</text>`,
);
for (const fe of canaries)
  out.push(
    `<path d="${cpath(fe)}" fill="${isTenerife(fe) ? GOLD : SPAIN}" stroke="${isTenerife(fe) ? GOLD_DEEP : EDGE}" stroke-width="1"/>`,
  );
const [tx, ty] = cproj([-16.6, 28.05]);
out.push(
  `<text x="${f(tx)}" y="${f(ty + 26)}" font-size="15" font-weight="600" text-anchor="middle" fill="${INK}">Tenerife</text>`,
);

// Legend.
out.push(
  `<g transform="translate(${W - 330},${H - 30})"><circle cx="0" cy="-5" r="8" fill="${INK}" stroke="${GOLD}" stroke-width="3"/><text x="16" y="0" font-size="14" fill="${INK3}">Kantoor Gold Estates</text><path d="M178,-5 L210,-5" stroke="${GOLD}" stroke-width="6" stroke-linecap="round"/><text x="220" y="0" font-size="14" fill="${INK3}">De costa's</text></g>`,
);
out.push("</svg>");

mkdirSync(join(root, "public/assets/maps"), { recursive: true });
writeFileSync(join(root, "public/assets/maps/spain-coast.svg"), out.join("\n") + "\n");
console.log("public/assets/maps/spain-coast.svg");
