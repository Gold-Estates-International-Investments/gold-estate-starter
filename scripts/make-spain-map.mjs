#!/usr/bin/env node
/**
 * Draws the sketch map of the Spanish coast for the Marktbarometer Spanje (landing page and
 * PDF) from src/data/spain-coast.json into public/assets/maps/spain-coast.svg.
 *   node scripts/make-spain-map.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const d = JSON.parse(readFileSync(join(root, "src/data/spain-coast.json"), "utf8"));

const W = 900;
const H = 620;
const LON0 = -5.7;
const LON1 = 0.6;
const LAT0 = 35.95;
const LAT1 = 39.65;
const k = Math.cos((37.8 * Math.PI) / 180);
const sx = (W - 230) / ((LON1 - LON0) * k);
const sy = (H - 40) / (LAT1 - LAT0);
const s = Math.min(sx, sy);
const X = (lon) => 20 + (lon - LON0) * k * s;
const Y = (lat) => 20 + (LAT1 - lat) * s;
const f = (n) => n.toFixed(1);
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const GOLD = "#b6a46e";
const INK = "#111214";
const LAND = "#efece4";
const SEA = "#f8f7f3";
const LINE = "#cfc9b8";

// Land: the coast, closed over the north-west.
const coast = d.coast.map(([la, lo]) => `${f(X(lo))},${f(Y(la))}`);
const land = `M${coast.join(" L")} L${f(X(LON0))},${f(Y(36.14))} L${f(X(LON0))},${f(Y(LAT1))} L${f(X(-0.33))},${f(Y(LAT1))} Z`;

const out = [];
out.push(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Open Sans, Arial, sans-serif">`,
);
out.push(`<rect width="${W}" height="${H}" fill="${SEA}"/>`);
out.push(`<path d="${land}" fill="${LAND}" stroke="${LINE}" stroke-width="1.5"/>`);
out.push(
  `<text x="${f(X(-3.2))}" y="${f(Y(38.6))}" font-size="15" letter-spacing="6" fill="#a49e8e">SPANJE</text>`,
);
out.push(
  `<text x="${f(X(-3.4))}" y="${f(Y(36.3))}" font-size="13" font-style="italic" fill="#b7b2a3">Middellandse Zee</text>`,
);

// East coast (Dénia → Orihuela Costa → Mazarrón): names in a column on the sea side, with a
// line to their place; south coast (Almería → Estepona): names under the coast, side by side.
const east = d.places.filter((p) => p.lon > -1.5).sort((a, b) => b.lat - a.lat);
const south = d.places.filter((p) => p.lon <= -1.5).sort((a, b) => b.lon - a.lon);
const colX = X(0.6) + 18;
let lastY = -99;
for (const p of east) {
  const px = X(p.lon);
  const py = Y(p.lat);
  const ly = Math.max(py, lastY + 19);
  lastY = ly;
  out.push(
    `<path d="M${f(px)},${f(py)} L${f(colX - 6)},${f(ly)}" stroke="${LINE}" stroke-width="1" fill="none"/>`,
  );
  out.push(
    `<circle cx="${f(px)}" cy="${f(py)}" r="${p.office ? 6 : 4}" fill="${p.office ? GOLD : INK}" stroke="#fff" stroke-width="1.5"/>`,
  );
  out.push(
    `<text x="${f(colX)}" y="${f(ly + 4.5)}" font-size="13.5" fill="${INK}"${p.office ? ' font-weight="700"' : ""}>${esc(p.name)}</text>`,
  );
}
// Two rows, from east to west, without overlap and inside the picture.
const rowEnd = [9999, 9999];
south.forEach((p, i) => {
  const row = i % 2;
  const px = X(p.lon);
  const py = Y(p.lat);
  const width = p.name.length * 7.4 + 14;
  const cx = Math.max(width / 2 + 8, Math.min(px, rowEnd[row] - width / 2));
  rowEnd[row] = cx - width / 2;
  const ly = Y(36.05) + 22 + row * 22;
  out.push(
    `<path d="M${f(px)},${f(py)} L${f(cx)},${f(ly - 13)}" stroke="${LINE}" stroke-width="1" fill="none"/>`,
  );
  out.push(
    `<circle cx="${f(px)}" cy="${f(py)}" r="4" fill="${INK}" stroke="#fff" stroke-width="1.5"/>`,
  );
  out.push(
    `<text x="${f(cx)}" y="${f(ly)}" font-size="13.5" text-anchor="middle" fill="${INK}">${esc(p.name)}</text>`,
  );
});
// Region names in gold, in the sea next to their coast.
for (const r of d.regions)
  out.push(
    `<text x="${f(X(r.lon))}" y="${f(Y(r.lat))}" font-size="12" font-weight="700" letter-spacing="2" text-anchor="middle" fill="${GOLD}">${esc(r.name.toUpperCase())}</text>`,
  );

// Tenerife in a box, bottom left.
const t = d.tenerife;
const bw = 250;
const bh = 170;
const bx = W - bw - 20;
const by = H - bh - 46;
const tk = Math.cos((28.3 * Math.PI) / 180);
const ts = 200 / ((-16.0 - -17.0) * tk);
const TX = (lon) => bx + 20 + (lon - -16.98) * tk * ts;
const TY = (lat) => by + 34 + (28.62 - lat) * ts;
out.push(
  `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${SEA}" stroke="${LINE}" stroke-width="1"/>`,
);
out.push(
  `<text x="${bx + 12}" y="${by + 20}" font-size="12" font-weight="700" letter-spacing="2" fill="${GOLD}">TENERIFE</text>`,
);
out.push(
  `<path d="M${t.outline.map(([la, lo]) => `${f(TX(lo))},${f(TY(la))}`).join(" L")} Z" fill="${LAND}" stroke="${LINE}" stroke-width="1.5"/>`,
);
for (const p of t.places) {
  const px = TX(p.lon);
  const py = TY(p.lat);
  out.push(
    `<circle cx="${f(px)}" cy="${f(py)}" r="3.5" fill="${INK}" stroke="#fff" stroke-width="1.2"/>`,
  );
  out.push(
    p.lon < -16.5 || p.name.startsWith("Puerto")
      ? `<text x="${f(px - 7)}" y="${f(py + 4)}" font-size="11.5" text-anchor="end" fill="${INK}">${esc(p.name)}</text>`
      : `<text x="${f(px + 7)}" y="${f(py + 4)}" font-size="11.5" fill="${INK}">${esc(p.name)}</text>`,
  );
}
// Legend: our office.
out.push(
  `<circle cx="${W - 196}" cy="${H - 22}" r="6" fill="${GOLD}" stroke="#fff" stroke-width="1.5"/><text x="${W - 184}" y="${H - 18}" font-size="12" fill="#6a6d72">Kantoor Gold Estates</text>`,
);
out.push("</svg>");

mkdirSync(join(root, "public/assets/maps"), { recursive: true });
writeFileSync(join(root, "public/assets/maps/spain-coast.svg"), out.join("\n") + "\n");
console.log("public/assets/maps/spain-coast.svg");
