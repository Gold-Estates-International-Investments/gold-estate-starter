import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/data/gold-estates";
import { resized } from "@/lib/photo";
import { drawLayout, type LayoutKey } from "./campaign-video-layouts";

/**
 * The campaign video of a region questionnaire, drawn on a canvas: an intro with the count and a
 * map of the region, four homes as cards (budget to top: price, one plus, one thing worth knowing),
 * "and N more", and an end card. Music is synthesised (Web Audio), so there are no rights to clear.
 * Plays in the PMS ad mock-ups and can be exported as a video file (MediaRecorder, real time).
 */

export interface VideoPlace {
  name: string;
  lat: number;
  lng: number;
  homes: number;
}

export interface VideoCard {
  home: Listing;
  tier: string;
  plus: string;
  note: string;
}

export interface VideoInput {
  region: string;
  total: number;
  cards: VideoCard[];
  more: Listing[];
  places: VideoPlace[];
  /** e.g. "17 dec 2026" */
  date: string;
  /** Social style of the ad set the video is for; changes the screen text. */
  style?: SocialStyle;
  /** Video layout (campaign-video-layouts.ts); the map story when empty. */
  layout?: LayoutKey | undefined;
}

/** Bruno's four social styles (one ad set each in every campaign). */
export type SocialStyle = "pioneer" | "driver" | "harmonizer" | "analyst";

export const SOCIAL_STYLES: { key: SocialStyle; label: string; nl: string }[] = [
  { key: "pioneer", label: "PIONEER", nl: "Pionier: dominant, mensgericht" },
  { key: "driver", label: "DRIVER", nl: "Controlerend: dominant, taakgericht" },
  { key: "harmonizer", label: "HARMONIZER", nl: "Faciliterend: meegaand, mensgericht" },
  { key: "analyst", label: "ANALYST", nl: "Analytisch: meegaand, taakgericht" },
];

interface StyleCopy {
  intro: (n: string) => string;
  end: [string, string];
  sub: [string, string];
  button: string;
}

/** Screen text per social style: the same scenes, a different voice. */
const COPY: Record<SocialStyle | "default", StyleCopy> = {
  default: {
    intro: (n) => `${n} nieuwbouwwoningen, wij kozen er 4.`,
    end: ["Welke past", "bij jou?"],
    sub: [
      "8 korte vragen. Je ziet meteen welke woningen",
      "passen, en je vaste adviseur helpt je verder.",
    ],
    button: "DOE DE GRATIS CHECK  →",
  },
  pioneer: {
    intro: (n) => `${n} nieuwbouwwoningen. Onze 4 favorieten.`,
    end: ["Welke past", "bij jou?"],
    sub: ["Ontdek in 1 minuut je match aan zee,", "en je vaste adviseur helpt je verder."],
    button: "ONTDEK JE MATCH  →",
  },
  driver: {
    intro: (n) => `${n} woningen. Jouw shortlist in 1 minuut.`,
    end: ["Jouw", "shortlist."],
    sub: ["8 vragen. Meteen je selectie op je scherm.", "Jij beslist wat je ermee doet."],
    button: "START DE CHECK  →",
  },
  harmonizer: {
    intro: (n) => `${n} woningen. Rustig zoeken, samen met ons.`,
    end: ["Rustig", "ontdekken?"],
    sub: ["8 eenvoudige vragen, op je eigen tempo.", "Je vaste adviseur denkt met je mee."],
    button: "DOE DE GRATIS CHECK  →",
  },
  analyst: {
    intro: (n) => `${n} woningen vergeleken. Dit zijn de cijfers.`,
    end: ["Vergelijk", "zelf."],
    sub: [
      "Filter op budget, type, slaapkamers en ligging.",
      "Prijzen zonder belastingen en kosten.",
    ],
    button: "VERGELIJK IN 8 VRAGEN  →",
  },
};
export const copyOf = (input: VideoInput) => COPY[input.style ?? "default"];

export const TIERS = ["Instap", "Middenklasse", "Hogere klasse", "Top van de kust"];

/** Plus point from what the database knows of the home. */
export function defaultPlus(h: Listing): string {
  if (h.tags.includes("sea")) return "Zeezicht";
  if (h.tags.includes("beach")) return "Dicht bij het strand";
  if (h.tags.includes("pool")) return "Met zwembad";
  if (h.tags.includes("golf")) return "Golf in de buurt";
  if (h.tags.includes("city")) return "Alles op wandelafstand";
  return `Nieuwbouw in ${townLabel(h.town)}`;
}

/** One thing worth knowing, from the data; edit it per home before you export. */
export function defaultNote(h: Listing): string {
  if (h.m2 && h.m2 < 80) return `Compact: ${h.m2} m² woonoppervlak`;
  return "Prijs zonder belastingen en aankoopkosten";
}

/** The video input of one variant (four homes) in one social style. */
export function variantInput(
  base: Omit<VideoInput, "cards" | "more" | "style" | "layout">,
  homes: Listing[],
  pool: Listing[],
  style: SocialStyle,
  layout?: LayoutKey,
): VideoInput {
  return {
    ...base,
    style,
    layout,
    cards: homes.map((home, i) => ({
      home,
      tier: TIERS[i] ?? "",
      ...cardLines(home, style, defaultPlus(home), defaultNote(home)),
    })),
    more: pool.filter((h) => !homes.some((x) => x.id === h.id)),
  };
}

/** Plus point and note on a home card, in the voice of the style. */
export function cardLines(
  h: Listing,
  style: SocialStyle | undefined,
  plus: string,
  note: string,
): { plus: string; note: string } {
  switch (style) {
    case "driver":
      return { plus, note: "Prijs zonder belastingen en kosten" };
    case "harmonizer":
      return { plus, note: "Je vaste adviseur helpt je verder" };
    case "analyst":
      return {
        plus: h.m2 && h.price ? `${eur(Math.round(h.price / h.m2))} per m² woonoppervlak` : plus,
        note,
      };
    default:
      return { plus, note };
  }
}

export const VIDEO_SECONDS = 30;
export const W = 1080;

export const INK = "#111214";
export const GOLD = "#b6a46e";
export const GOLD_HI = "#cbbb88";
export const WHITE = "#ffffff";
export const MUTED = "rgba(255,255,255,0.68)";

export const FONT = '"Open Sans", "Helvetica Neue", Arial, sans-serif';

export const eur = (n: number) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
export const fmt = (n: number) => new Intl.NumberFormat("nl-BE").format(n);
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t: number) => Math.pow(clamp(t), 2);
/** 0→1 over [a, b] with ease-out. */
export const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));

export const townLabel = (t: string) =>
  t.split(" / ")[0]!.replace(/^La Villajoyosa$/, "Villajoyosa");

/** Photos come through our own domain (src/routes/media/foto.ts), so the canvas can be exported. */
export const photoUrl = (src: string) =>
  src.startsWith("/") ? src : `/media/foto?u=${encodeURIComponent(src)}`;

function loadImage(src: string, cors = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface Assets {
  logo: HTMLImageElement | null;
  /** Dark logo for the light scenes. */
  logoDark: HTMLImageElement | null;
  photos: Map<string, HTMLImageElement | null>;
}

export async function loadAssets(input: VideoInput): Promise<Assets> {
  const homes = [...input.cards.map((c) => c.home), ...input.more];
  const photos = new Map<string, HTMLImageElement | null>();
  const [logo, logoDark] = await Promise.all([
    loadImage("/assets/logo-negative.svg"),
    loadImage("/assets/logo-positive.svg"),
    ...homes.map(async (h) => {
      if (!h.img || photos.has(h.img)) return;
      photos.set(h.img, null);
      // The resized copy (same service as the site's cards, with CORS) keeps the canvas
      // exportable; our own proxy is the fallback.
      const img =
        (await loadImage(resized(h.img, 1080), true)) ?? (await loadImage(photoUrl(h.img)));
      photos.set(h.img, img);
    }),
  ]);
  return { logo, logoDark, photos };
}

/* ------------------------------------------------------------------ drawing helpers */

export function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  opts: { weight?: number; color?: string; align?: CanvasTextAlign; alpha?: number } = {},
) {
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.font = `${opts.weight ?? 400} ${size}px ${FONT}`;
  ctx.fillStyle = opts.color ?? WHITE;
  ctx.textAlign = opts.align ?? "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** Word-wraps into at most `lines` lines; returns the y below the last line. */
export function wrap(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  lh: number,
  lines: number,
  opts: { weight?: number; color?: string; alpha?: number } = {},
) {
  ctx.save();
  ctx.font = `${opts.weight ?? 400} ${size}px ${FONT}`;
  const words = s.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] = `${out[lines - 1]!.replace(/\s+\S*$/, "")}…`;
  }
  ctx.restore();
  out.forEach((l, i) => text(ctx, l, x, y + i * lh, size, opts));
  return y + out.length * lh;
}

export function chip(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  opts: { bg?: string; color?: string; size?: number; align?: "left" | "right" } = {},
) {
  const size = opts.size ?? 26;
  ctx.save();
  ctx.font = `700 ${size}px ${FONT}`;
  const w = ctx.measureText(s).width + size * 1.2;
  const h = size * 1.75;
  const x0 = opts.align === "right" ? x - w : x;
  rr(ctx, x0, y, w, h, h / 2);
  ctx.fillStyle = opts.bg ?? "rgba(17,18,20,0.78)";
  ctx.fill();
  ctx.fillStyle = opts.color ?? WHITE;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x0 + size * 0.6, y + h / 2 + 1);
  ctx.restore();
  return w;
}

/** Photo with a slow zoom ("Ken Burns"), cover-fitted into the box. */
export function photo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom: number,
  r = 0,
) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  if (!img) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "#3a4a5c");
    g.addColorStop(1, "#c9b98a");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  } else {
    const s = Math.max(w / img.width, h / img.height) * zoom;
    const iw = img.width * s;
    const ih = img.height * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  ctx.restore();
}

export function check(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  mark: "check" | "info",
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = r * 0.22;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (mark === "check") {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
    ctx.stroke();
  } else {
    ctx.fillRect(cx - r * 0.09, cy - r * 0.15, r * 0.18, r * 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ map */

/**
 * Coastline of the Costa Blanca Noord (Alicante → Oliva), lat/lng, traced by hand from the
 * map at about 1 km precision: enough for a clear picture of where the towns lie, not for
 * navigation. Other regions fall back to the bounds of their towns without a coastline.
 */
const COASTS: Record<
  string,
  {
    bounds: [number, number, number, number];
    coast: [number, number][];
    land: [number, number][];
    hills: [number, number, string?][];
  }
> = {
  "Costa Blanca Noord": {
    // [lat min, lat max, lng min, lng max]
    bounds: [38.3, 38.93, -0.62, 0.3],
    coast: [
      [38.2, -0.55],
      [38.3, -0.51],
      [38.335, -0.485],
      [38.348, -0.44],
      [38.355, -0.405],
      [38.375, -0.41],
      [38.405, -0.405],
      [38.428, -0.39],
      [38.46, -0.33],
      [38.49, -0.27],
      [38.505, -0.232],
      [38.523, -0.168],
      [38.531, -0.15],
      [38.535, -0.13],
      [38.537, -0.117],
      [38.548, -0.075],
      [38.558, -0.055],
      [38.57, -0.066],
      [38.587, -0.055],
      [38.598, -0.045],
      [38.612, -0.02],
      [38.622, 0.005],
      [38.632, 0.045],
      [38.628, 0.075],
      [38.64, 0.08],
      [38.66, 0.068],
      [38.69, 0.105],
      [38.686, 0.14],
      [38.689, 0.159],
      [38.715, 0.2],
      [38.732, 0.234],
      [38.755, 0.205],
      [38.775, 0.19],
      [38.8, 0.197],
      [38.82, 0.165],
      [38.835, 0.14],
      [38.842, 0.11],
      [38.88, 0.02],
      [38.925, -0.08],
      [39.0, -0.16],
    ],
    // Land closes the coastline through the north-west.
    land: [
      [39.0, -0.9],
      [38.2, -0.9],
    ],
    hills: [
      [38.62, -0.21, "Puig Campana"],
      [38.67, -0.31],
      [38.66, -0.06, "Bernia"],
      [38.8, 0.13, "Montgó"],
      [38.72, -0.15],
      [38.55, -0.4],
    ],
  },
};

const SEA_A = "#cfe3e8";
const SEA_B = "#a9cdd6";
const LAND_A = "#f3ecdc";
const LAND_B = "#e4d8bb";
export const PAPER = "#f6f5f2";

/**
 * The first impression per social style (Bruno, 17 dec: the style must show in the first
 * seconds, not only on the end card): its own hook, colours and badge in every layout.
 */
export interface StyleLook {
  hook: (n: string) => [string, string];
  sub: string;
  badge: string;
  accent: string;
  /** Text on the accent colour. */
  onAccent: string;
  bg: string;
}
export const LOOKS: Record<SocialStyle | "default", StyleLook> = {
  default: {
    hook: (n) => [`${n} nieuwbouwwoningen.`, "Welke past bij jou?"],
    sub: "Doe de gratis check: 8 korte vragen.",
    badge: "NIEUWBOUW",
    accent: GOLD,
    onAccent: INK,
    bg: PAPER,
  },
  pioneer: {
    hook: () => ["NIEUW aan zee.", "Welke kies jij?"],
    sub: "Ontdek in 1 minuut je match aan de Costa Blanca.",
    badge: "+++ NIEUW +++",
    accent: "#e0482d",
    onAccent: WHITE,
    bg: "#fff6f1",
  },
  driver: {
    hook: (n) => [`${n} woningen.`, "Jouw shortlist in 60 sec."],
    sub: "Jij kiest budget en ligging. Wij filteren.",
    badge: "RESULTAAT",
    accent: INK,
    onAccent: GOLD_HI,
    bg: "#ffffff",
  },
  harmonizer: {
    hook: () => ["Rustig zoeken,", "samen met je adviseur."],
    sub: "Op je eigen tempo, zonder druk.",
    badge: "SAMEN",
    accent: "#3d7c6b",
    onAccent: WHITE,
    bg: "#f1f6f3",
  },
  analyst: {
    hook: (n) => [`${n} woningen`, "naast elkaar gelegd."],
    sub: "Prijs, m² en ligging: vergelijk zelf.",
    badge: "IN CIJFERS",
    accent: "#244f79",
    onAccent: WHITE,
    bg: "#f1f4f8",
  },
};
export const lookOf = (input: VideoInput) => LOOKS[input.style ?? "default"];

function projector(
  region: string,
  places: VideoPlace[],
  box: { x: number; y: number; w: number; h: number },
) {
  const c = COASTS[region];
  let [la0, la1, lo0, lo1] = c?.bounds ?? [0, 0, 0, 0];
  if (!c) {
    const lats = places.map((p) => p.lat);
    const lngs = places.map((p) => p.lng);
    [la0, la1, lo0, lo1] = [
      Math.min(...lats) - 0.05,
      Math.max(...lats) + 0.05,
      Math.min(...lngs) - 0.05,
      Math.max(...lngs) + 0.05,
    ];
  }
  const k = Math.cos(((la0 + la1) / 2) * (Math.PI / 180));
  const spanX = Math.max(0.01, (lo1 - lo0) * k);
  const spanY = Math.max(0.01, la1 - la0);
  const scale = Math.min(box.w / spanX, box.h / spanY);
  const ox = box.x + (box.w - spanX * scale) / 2;
  const oy = box.y + (box.h - spanY * scale) / 2;
  return (lat: number, lng: number) => ({
    x: ox + (lng - lo0) * k * scale,
    y: oy + (la1 - lat) * scale,
  });
}

/** Sea, land with soft relief, the coastline in gold, and the towns with their number of homes. */
function drawMap(
  ctx: CanvasRenderingContext2D,
  input: VideoInput,
  box: { x: number; y: number; w: number; h: number },
  p: { land: number; pins: number; picks: number },
) {
  const pr = projector(input.region, input.places, box);
  const c = COASTS[input.region];
  ctx.save();
  rr(ctx, box.x, box.y, box.w, box.h, 28);
  ctx.clip();
  const sea = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  sea.addColorStop(0, SEA_A);
  sea.addColorStop(1, SEA_B);
  ctx.fillStyle = sea;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  if (c) {
    // Land.
    ctx.save();
    ctx.globalAlpha = p.land;
    ctx.beginPath();
    [...c.coast, ...c.land].forEach(([la, lo], i) => {
      const q = pr(la, lo);
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    });
    ctx.closePath();
    const land = ctx.createLinearGradient(box.x, box.y, box.x + box.w * 0.7, box.y + box.h);
    land.addColorStop(0, LAND_B);
    land.addColorStop(1, LAND_A);
    ctx.fillStyle = land;
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const [la, lo, name] of c.hills) {
      const q = pr(la, lo);
      const r = box.w * 0.08;
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, "rgba(140,128,86,0.2)");
      g.addColorStop(1, "rgba(140,128,86,0)");
      ctx.fillStyle = g;
      ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      if (name) {
        ctx.beginPath();
        ctx.moveTo(q.x - 14, q.y + 8);
        ctx.lineTo(q.x, q.y - 12);
        ctx.lineTo(q.x + 14, q.y + 8);
        ctx.closePath();
        ctx.fillStyle = "rgba(115,100,58,0.55)";
        ctx.fill();
        text(ctx, name, q.x, q.y + 34, 19, {
          color: "rgba(80,70,40,0.7)",
          align: "center",
          weight: 600,
        });
      }
    }
    ctx.restore();
    // Coastline in gold, drawn as it appears.
    ctx.beginPath();
    const n = Math.max(2, Math.round(c.coast.length * p.land));
    c.coast.slice(0, n).forEach(([la, lo], i) => {
      const q = pr(la, lo);
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    });
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
    text(ctx, "MIDDELLANDSE ZEE", box.x + box.w - 36, box.y + box.h - 40, 24, {
      weight: 700,
      color: "rgba(40,80,95,0.55)",
      align: "right",
      alpha: p.land,
    });
  }
  // Towns: a gold pin with the number of homes; the four picks get a dark pin.
  const picks = new Set(input.cards.map((x) => townLabel(x.home.town)));
  // The biggest towns, skipping one that would sit on top of a bigger neighbour.
  const towns: VideoPlace[] = [];
  for (const t of [...input.places].sort((a, b) => b.homes - a.homes)) {
    const q = pr(t.lat, t.lng);
    if (towns.some((o) => Math.hypot(pr(o.lat, o.lng).x - q.x, pr(o.lat, o.lng).y - q.y) < 44))
      continue;
    towns.push(t);
    if (towns.length === 8) break;
  }
  towns.forEach((t, i) => {
    const a = clamp(p.pins * towns.length - i);
    if (a <= 0) return;
    const q = pr(t.lat, t.lng);
    const picked = picks.has(townLabel(t.name)) && p.picks > 0;
    const r = 15 + Math.min(16, Math.sqrt(t.homes) * 2.2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * (0.6 + a * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = picked ? INK : GOLD;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = WHITE;
    ctx.stroke();
    text(ctx, fmt(t.homes), q.x, q.y + 8, 22, {
      weight: 700,
      color: picked ? GOLD_HI : INK,
      align: "center",
    });
    // Label on the land side (left of the coast).
    ctx.font = `700 24px ${FONT}`;
    const label = townLabel(t.name);
    const lw = ctx.measureText(label).width + 24;
    const left = q.x - r - 10 - lw;
    const lx = left < box.x + 12 ? q.x + r + 10 : left;
    rr(ctx, lx, q.y - 20, lw, 40, 20);
    ctx.fillStyle = picked ? INK : "rgba(255,255,255,0.92)";
    ctx.fill();
    text(ctx, label, lx + 12, q.y + 8, 24, { weight: 700, color: picked ? WHITE : INK });
    ctx.restore();
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ scenes */

const INTRO = 5;
const CARD = 4.5;
const MORE_AT = INTRO + 4 * CARD; // 23
const END_AT = 26.5;

/** Logo top left (dark or light version), optional label top right. */
export function header(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  top: number,
  light: boolean,
  right?: string,
) {
  const logo = light ? a.logoDark : a.logo;
  if (logo) {
    const h = 46;
    ctx.drawImage(logo, 60, top, (logo.width / logo.height) * h, h);
  } else text(ctx, "GOLD ESTATES", 60, top + 36, 34, { weight: 700, color: light ? INK : GOLD_HI });
  if (right)
    text(ctx, right, W - 60, top + 32, 22, {
      weight: 700,
      color: light ? "#6b6658" : MUTED,
      align: "right",
    });
}

function drawIntro(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const top = H > 1500 ? 150 : 56;
  header(ctx, a, top, true);
  const look = lookOf(input);
  const hook = look.hook(fmt(input.total));
  // The hook stands from the very first frame: that is the first impression of the style.
  chip(ctx, look.badge, W - 60, top + 2, {
    bg: look.accent,
    color: look.onAccent,
    size: 24,
    align: "right",
  });
  const y0 = top + 150;
  text(ctx, hook[0], 60, y0, 72, { weight: 800, color: INK });
  text(ctx, hook[1], 60, y0 + 74, 60, {
    weight: 800,
    color: look.accent === INK ? "#8a7640" : look.accent,
  });
  ctx.fillStyle = GOLD;
  ctx.fillRect(60, y0 + 104, 140 * seg(t, 0.2, 1.0), 5);
  text(ctx, input.region, W - 60, y0 + 110, 26, {
    weight: 700,
    color: "#6b6658",
    align: "right",
  });
  const box = { x: 40, y: y0 + 140, w: W - 80, h: H - (y0 + 140) - (H > 1500 ? 230 : 60) };
  drawMap(ctx, input, box, {
    land: seg(t, 0.2, 1.6),
    pins: seg(t, 1.2, 3.0),
    picks: seg(t, 3.3, 3.9),
  });
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  i: number,
  input: VideoInput,
  a: Assets,
) {
  const c = input.cards[i]!;
  const h = c.home;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const top = H > 1500 ? 150 : 56;
  header(ctx, a, top, true, `${i + 1} / 4`);
  const inA = seg(t, 0, 0.5);
  const outA = easeIn((t - (CARD - 0.3)) / 0.3);
  ctx.save();
  ctx.globalAlpha = clamp(inA * 1.4) * (1 - outA);

  // Photo, full width, with a gold rule under it.
  const py = top + 90;
  const ph = Math.round((H - py) * 0.5);
  const reveal = inA;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, py, W * reveal, ph);
  ctx.clip();
  photo(ctx, a.photos.get(h.img), 0, py, W, ph, 1.03 + t * 0.025, 0);
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, py + ph, W * reveal, 8);
  // Tier ribbon (gold) and town label on the photo.
  ctx.save();
  ctx.font = `700 26px ${FONT}`;
  const tier = c.tier.toUpperCase();
  const tw = ctx.measureText(tier).width + 48;
  ctx.fillStyle = GOLD;
  ctx.fillRect(W - tw, py + 40, tw, 58);
  ctx.restore();
  text(ctx, tier, W - tw + 24, py + 79, 26, { weight: 700, color: INK });

  const x = 60;
  let ty = py + ph + 80;
  text(ctx, townLabel(h.town).toUpperCase(), x, ty, 26, { weight: 700, color: "#73643a" });
  ty += 58;
  ty = wrap(ctx, h.title, x, ty, W - 120, 48, 58, 2, { weight: 700, color: INK });
  const facts = [
    h.beds ? `${h.beds} slaapkamer${h.beds === 1 ? "" : "s"}` : "",
    h.m2 ? `${h.m2} m²` : "",
    "nieuwbouw",
  ]
    .filter(Boolean)
    .join("  ·  ");
  text(ctx, facts, x, ty + 6, 30, { color: "#4a4740" });
  ty += 96;
  const price = Math.round((h.price * seg(t, 0.4, 1.4)) / 100) * 100;
  text(ctx, "vanaf", x, ty - 2, 30, { color: "#6b6658" });
  text(ctx, eur(price), x + 100, ty + 6, 76, { weight: 700, color: INK });

  const ly = ty + 76;
  const plusA = seg(t, 1.5, 1.9);
  const noteA = seg(t, 2.1, 2.5);
  ctx.save();
  ctx.globalAlpha *= plusA;
  check(ctx, x + 20, ly, 20, GOLD, "check");
  wrap(ctx, c.plus, x + 56, ly + 11, W - 140, 32, 40, 1, { weight: 600, color: INK });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= noteA;
  check(ctx, x + 20, ly + 62, 20, "#d9d3c2", "info");
  wrap(ctx, c.note, x + 56, ly + 73, W - 140, 30, 40, 1, { color: "#4a4740" });
  ctx.restore();
  ctx.restore();
  text(
    ctx,
    `Prijzen: gold-estates.com, ${input.date}, zonder belastingen en kosten. Onder voorbehoud.`,
    W / 2,
    H - (H > 1500 ? 170 : 34),
    20,
    { color: "#8a8577", align: "center" },
  );
}

function drawMore(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const top = H > 1500 ? 150 : 56;
  header(ctx, a, top, true);
  const rest = Math.max(0, input.total - input.cards.length);
  const fade = seg(t, 0, 0.5);
  text(ctx, `En nog ${fmt(rest)} andere.`, 60, top + 160, 66, {
    weight: 700,
    color: INK,
    alpha: fade,
  });
  const prices = input.more.map((m) => m.price);
  if (prices.length)
    text(
      ctx,
      `Van ${eur(Math.min(...prices))} tot ${eur(Math.max(...prices))}`,
      60,
      top + 218,
      32,
      { color: "#4a4740", alpha: fade },
    );
  // Mosaic: one big photo, then small ones.
  const items = input.more.slice(0, 5);
  const gx = 60;
  const gy = top + 270;
  const gw = W - 120;
  const gh = H - gy - (H > 1500 ? 230 : 60);
  const gap = 14;
  const cells = [
    { x: gx, y: gy, w: gw, h: gh * 0.48 - gap / 2 },
    { x: gx, y: gy + gh * 0.48 + gap / 2, w: gw / 2 - gap / 2, h: gh * 0.26 - gap },
    {
      x: gx + gw / 2 + gap / 2,
      y: gy + gh * 0.48 + gap / 2,
      w: gw / 2 - gap / 2,
      h: gh * 0.26 - gap,
    },
    { x: gx, y: gy + gh * 0.74, w: gw / 2 - gap / 2, h: gh * 0.26 },
    { x: gx + gw / 2 + gap / 2, y: gy + gh * 0.74, w: gw / 2 - gap / 2, h: gh * 0.26 },
  ];
  items.forEach((m, k) => {
    const cell = cells[k]!;
    const p = seg(t, 0.25 + k * 0.2, 0.8 + k * 0.2);
    if (p <= 0) return;
    ctx.save();
    ctx.globalAlpha = p;
    photo(ctx, a.photos.get(m.img), cell.x, cell.y, cell.w, cell.h, 1.08 - p * 0.04, 6);
    ctx.font = `700 26px ${FONT}`;
    const label = `${townLabel(m.town)} · ${eur(m.price)}`;
    const lw = ctx.measureText(label).width + 28;
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.fillRect(cell.x, cell.y + cell.h - 52, lw, 52);
    text(ctx, label, cell.x + 14, cell.y + cell.h - 17, 26, { weight: 700, color: INK });
    ctx.restore();
  });
}

export function drawEnd(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#16171a");
  bg.addColorStop(1, INK);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const top = H > 1500 ? 150 : 56;
  header(ctx, a, top, false);
  const f = seg(t, 0, 0.6);
  const cy = H / 2 - 150;
  ctx.save();
  ctx.globalAlpha = f;
  ctx.translate(0, (1 - f) * 24);
  ctx.fillStyle = GOLD;
  ctx.fillRect(60, cy - 110, 120, 6);
  const copy = copyOf(input);
  text(ctx, copy.end[0], 60, cy, 100, { weight: 300 });
  text(ctx, copy.end[1], 60, cy + 112, 100, { weight: 700, color: GOLD_HI });
  text(ctx, copy.sub[0], 60, cy + 204, 34, { color: MUTED });
  text(ctx, copy.sub[1], 60, cy + 252, 34, { color: MUTED });
  ctx.restore();
  const b = seg(t, 0.6, 1.1);
  ctx.save();
  ctx.globalAlpha = b;
  const by = cy + 320;
  const look = lookOf(input);
  const accent = look.accent === INK ? GOLD : look.accent;
  const pulse = 1 + 0.035 * Math.sin(t * Math.PI * 2.4);
  ctx.save();
  ctx.translate(W / 2, by + 59);
  ctx.scale(pulse, pulse);
  ctx.translate(-W / 2, -(by + 59));
  rr(ctx, 60, by, W - 120, 118, 59);
  ctx.fillStyle = accent;
  ctx.fill();
  text(ctx, copy.button, W / 2, by + 72, 38, {
    weight: 700,
    color: look.accent === INK ? INK : look.onAccent,
    align: "center",
  });
  ctx.restore();
  ctx.restore();
  text(ctx, "Gold Estates | International Investments", W / 2, by + 200, 28, {
    weight: 600,
    color: GOLD_HI,
    align: "center",
    alpha: b,
  });
  text(ctx, "Afspraak is afspraak.", W / 2, by + 244, 26, {
    color: MUTED,
    align: "center",
    alpha: b,
  });
}

/**
 * Reels and stories safe zones (Bruno, 17 Dec 2026): Meta covers roughly the top 14% and the
 * bottom 35% of a 9:16 video with its own buttons and captions. So the 9:16 video is the 4:5
 * video, scaled into the free band (14%–65% of the height), on a blurred, darkened copy of the
 * same frame that fills the screen. No title, price or button ever lands under an overlay.
 */
export const REEL_SAFE_TOP = 0.14;
export const REEL_SAFE_BOTTOM = 0.65;
const FEED_H = 1350;
let feedCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;

function feedLayer(): {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D;
} {
  if (!feedCanvas) {
    if (typeof OffscreenCanvas !== "undefined") feedCanvas = new OffscreenCanvas(W, FEED_H);
    else {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = FEED_H;
      feedCanvas = c;
    }
  }
  return {
    canvas: feedCanvas,
    ctx: feedCanvas.getContext("2d") as unknown as CanvasRenderingContext2D,
  };
}

/** Draws frame t (seconds) of the video. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  if (H <= FEED_H) {
    drawFeedFrame(ctx, t, H, input, a);
    return;
  }
  const feed = feedLayer();
  feed.ctx.clearRect(0, 0, W, FEED_H);
  drawFeedFrame(feed.ctx, t, FEED_H, input, a);
  // Background: the same frame, covering the screen, blurred and darkened.
  const cover = H / FEED_H;
  ctx.save();
  ctx.fillStyle = "#111214";
  ctx.fillRect(0, 0, W, H);
  ctx.filter = "blur(36px)";
  ctx.drawImage(feed.canvas, (W - W * cover) / 2, 0, W * cover, H);
  ctx.filter = "none";
  ctx.fillStyle = "rgba(17,18,20,0.55)";
  ctx.fillRect(0, 0, W, H);
  // Foreground: the full 4:5 frame inside the safe band.
  const top = Math.round(H * REEL_SAFE_TOP);
  const bandH = Math.round(H * REEL_SAFE_BOTTOM) - top;
  const scale = bandH / FEED_H;
  const w = W * scale;
  const x = (W - w) / 2;
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40;
  ctx.drawImage(feed.canvas, x, top, w, bandH);
  ctx.restore();
}

function drawFeedFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  if (input.layout && input.layout !== "kaart") {
    drawLayout(ctx, t, H, input, a);
    return;
  }
  ctx.save();
  if (t < INTRO) drawIntro(ctx, t, H, input, a);
  else if (t < MORE_AT) {
    const i = Math.min(3, Math.floor((t - INTRO) / CARD));
    drawCard(ctx, t - INTRO - i * CARD, H, i, input, a);
  } else if (t < END_AT) drawMore(ctx, t - MORE_AT, H, input, a);
  else drawEnd(ctx, t - END_AT, H, input, a);
  // Scene changes: a short gold wipe.
  for (const cut of [INTRO, MORE_AT, END_AT]) {
    const d = t - cut;
    if (d > -0.25 && d < 0.25) {
      const k = (d + 0.25) / 0.5;
      ctx.fillStyle = GOLD;
      ctx.fillRect(W * (k * 2 - 1), 0, W, H);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ music */

/**
 * An upbeat, warm house-pop loop (112 BPM, Am–F–C–G) built from oscillators: kick, off-beat
 * hats, bass, a soft chord pad and a plucked arpeggio. Starts at `t0` on the context's clock.
 */
export function scheduleMusic(ac: BaseAudioContext, out: AudioNode, t0: number, seconds: number) {
  const bpm = 112;
  const beat = 60 / bpm;
  const master = ac.createGain();
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(0.9, t0 + 0.4);
  master.gain.setValueAtTime(0.9, t0 + seconds - 1.8);
  master.gain.linearRampToValueAtTime(0, t0 + seconds);
  const comp = ac.createDynamicsCompressor();
  master.connect(comp).connect(out);

  const noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
  // Am, F, C, G (root notes and triads)
  const chords = [
    [57, 60, 64],
    [53, 57, 60],
    [48, 52, 55],
    [55, 59, 62],
  ];
  const bassRoots = [45, 41, 48, 43];

  const note = (
    type: OscillatorType,
    freq: number,
    at: number,
    dur: number,
    vol: number,
    cutoff = 4000,
  ) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    const f = ac.createBiquadFilter();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    f.type = "lowpass";
    f.frequency.setValueAtTime(cutoff, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(f).connect(g).connect(master);
    o.start(at);
    o.stop(at + dur + 0.05);
  };

  const beats = Math.ceil(seconds / beat);
  for (let b = 0; b < beats; b++) {
    const at = t0 + b * beat;
    const bar = Math.floor(b / 4);
    const ci = bar % 4;
    // Kick (from bar 2, so the intro breathes).
    if (bar >= 1) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.setValueAtTime(140, at);
      o.frequency.exponentialRampToValueAtTime(42, at + 0.14);
      g.gain.setValueAtTime(0.9, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
      o.connect(g).connect(master);
      o.start(at);
      o.stop(at + 0.35);
    }
    // Off-beat hat.
    if (bar >= 1) {
      const s = ac.createBufferSource();
      const f = ac.createBiquadFilter();
      const g = ac.createGain();
      s.buffer = noise;
      f.type = "highpass";
      f.frequency.value = 7000;
      const hat = at + beat / 2;
      g.gain.setValueAtTime(0.16, hat);
      g.gain.exponentialRampToValueAtTime(0.0001, hat + 0.06);
      s.connect(f).connect(g).connect(master);
      s.start(hat);
      s.stop(hat + 0.08);
    }
    // Bass on the off-beat eighths.
    note("triangle", midi(bassRoots[ci]!), at + beat / 2, beat * 0.45, 0.32, 900);
    // Pad: once per bar.
    if (b % 4 === 0) {
      for (const n of chords[ci]!) {
        note("sawtooth", midi(n), at, beat * 4, 0.045, 1400);
        note("sawtooth", midi(n) * 1.004, at, beat * 4, 0.035, 1400);
      }
    }
    // Plucked arpeggio, sixteenths, from bar 3.
    if (bar >= 2) {
      const ch = chords[ci]!;
      for (let s = 0; s < 4; s++) {
        const n = ch[(b * 4 + s) % 3]! + 12 + (s === 3 ? 7 : 0);
        note("triangle", midi(n), at + (s * beat) / 4, 0.16, 0.08, 3200);
      }
    }
  }
}

/** The music loop as a WAV file (blob URL), rendered offline once per page. */
let music: Promise<string | null> | null = null;
function musicUrl(): Promise<string | null> {
  music ??= musicWav(22050)
    .then((b) => URL.createObjectURL(b))
    .catch(() => null);
  return music;
}

/** The music loop rendered offline as a mono WAV (also used by the server-side render). */
export async function musicWav(rate = 44100): Promise<Blob> {
  const ac = new OfflineAudioContext(1, rate * VIDEO_SECONDS, rate);
  scheduleMusic(ac, ac.destination, 0, VIDEO_SECONDS);
  const buf = await ac.startRendering();
  const data = buf.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o: number, v: string) =>
    [...v].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  out.setUint32(4, 36 + data.length * 2, true);
  str(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, "data");
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++)
    out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i]!)) * 0x7fff, true);
  return new Blob([out], { type: "audio/wav" });
}

/* ------------------------------------------------------------------ player */

export function CampaignVideo({
  input,
  ratio,
  className,
}: {
  input: VideoInput;
  ratio: "4:5" | "9:16";
  className?: string;
}) {
  const H = ratio === "9:16" ? 1920 : 1350;
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const assets = useRef<Assets | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const soundOn = useRef(false);
  soundOn.current = sound;
  const [t, setT] = useState(0);
  const clock = useRef<{ start: number; from: number } | null>(null);
  const key = JSON.stringify([
    input.cards.map((c) => [c.home.id, c.plus, c.note, c.tier]),
    input.total,
  ]);

  useEffect(() => {
    let live = true;
    setReady(false);
    void loadAssets(input).then((a) => {
      if (!live) return;
      assets.current = a;
      setReady(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Draw the current frame.
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !assets.current) return;
    drawFrame(ctx, t, H, input, assets.current);
  }, [t, ready, H, input]);

  // Autoplay (muted) once the photos are in, unless the viewer prefers less motion.
  useEffect(() => {
    if (!ready) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
    else setT(INTRO + 0.5 * CARD + 2.5);
  }, [ready]);

  useEffect(() => {
    if (!playing) {
      clock.current = null;
      return;
    }
    let id = 0;
    clock.current = { start: performance.now(), from: t };
    const tick = (now: number) => {
      const c = clock.current;
      if (!c) return;
      let nt = c.from + (now - c.start) / 1000;
      if (nt >= VIDEO_SECONDS) {
        nt = 0;
        clock.current = { start: now, from: 0 };
        if (soundOn.current) startSound(0);
      }
      setT(nt);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // The music is rendered once to a WAV file and played by an <audio> element: iPhones play
  // media elements also with the ring switch on silent, unlike Web Audio.
  const track = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!ready || track.current) return;
    void musicUrl().then((url) => {
      if (!url) return;
      const el = new Audio(url);
      el.preload = "auto";
      el.setAttribute("playsinline", "");
      track.current = el;
    });
  }, [ready]);
  const stopSound = () => {
    track.current?.pause();
  };
  const startSound = (from: number) => {
    const el = track.current;
    if (!el) return;
    el.currentTime = from;
    void el.play().catch(() => setSound(false));
  };
  useEffect(() => stopSound, []);

  const toggleSound = () => {
    if (sound) {
      stopSound();
      setSound(false);
    } else {
      startSound(t);
      setSound(true);
      setPlaying(true);
    }
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      stopSound();
      setSound(false);
    } else setPlaying(true);
  };

  return (
    <div className={`relative ${className ?? ""}`}>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        className="block h-auto w-full bg-[#111214]"
        role="img"
        aria-label={`Campagnevideo ${input.region}`}
      />
      <div className="absolute right-2 top-2 z-10 flex gap-1.5">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSound();
          }}
          className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-black/65 px-3 text-[13px] font-semibold text-white hover:bg-black/80"
          aria-label={sound ? "Geluid uit" : "Geluid aan"}
          aria-pressed={sound}
        >
          <span aria-hidden="true">{sound ? "🔊" : "🔇"}</span>
          {!sound && <span>Tik voor geluid</span>}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePlay();
          }}
          className="grid h-11 w-11 place-items-center rounded-full bg-black/65 text-white hover:bg-black/80"
          aria-label={playing ? "Pauzeren" : "Afspelen"}
        >
          {playing ? "❚❚" : "▶"}
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20" aria-hidden="true">
        <span
          className="block h-full bg-[#cbbb88]"
          style={{ width: `${(t / VIDEO_SECONDS) * 100}%` }}
        />
      </div>
      {!ready && (
        <p className="absolute inset-0 grid place-items-center text-sm text-white/70">
          Video laden…
        </p>
      )}
    </div>
  );
}

/**
 * Records the video in real time (30 s) with its music and returns the file. MP4 where the
 * browser can record it (recent Chrome and Safari), else WebM.
 */
export async function exportVideo(
  input: VideoInput,
  ratio: "4:5" | "9:16",
  onProgress: (p: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const H = ratio === "9:16" ? 1920 : 1350;
  const a = await loadAssets(input);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  drawFrame(ctx, 0, H, input, a);
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  const stream = new MediaStream([
    ...c.captureStream(30).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const types = [
    "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  const mimeType = types.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const rec = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 8_000_000,
  });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  const t0 = ac.currentTime + 0.15;
  scheduleMusic(ac, dest, t0, VIDEO_SECONDS);
  rec.start(500);
  const start = performance.now() + 150;
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = Math.max(0, (performance.now() - start) / 1000);
      drawFrame(ctx, Math.min(t, VIDEO_SECONDS - 0.001), H, input, a);
      onProgress(clamp(t / VIDEO_SECONDS));
      if (t < VIDEO_SECONDS) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  void ac.close();
  const type = rec.mimeType || mimeType || "video/webm";
  return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
}
