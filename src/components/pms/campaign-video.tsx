import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/data/gold-estates";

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
}

export const VIDEO_SECONDS = 30;
const W = 1080;

const INK = "#111214";
const INK2 = "#1c1d21";
const GOLD = "#b6a46e";
const GOLD_HI = "#cbbb88";
const WHITE = "#ffffff";
const MUTED = "rgba(255,255,255,0.68)";
const GREEN = "#5fb87a";
const AMBER = "#e0a43c";

const FONT = '"Open Sans", "Helvetica Neue", Arial, sans-serif';

const eur = (n: number) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
const fmt = (n: number) => new Intl.NumberFormat("nl-BE").format(n);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = (t: number) => Math.pow(clamp(t), 2);
/** 0→1 over [a, b] with ease-out. */
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));

export const townLabel = (t: string) =>
  t.split(" / ")[0]!.replace(/^La Villajoyosa$/, "Villajoyosa");

/** Photos come through our own domain (src/routes/media/foto.ts), so the canvas can be exported. */
export const photoUrl = (src: string) =>
  src.startsWith("/") ? src : `/media/foto?u=${encodeURIComponent(src)}`;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface Assets {
  logo: HTMLImageElement | null;
  photos: Map<string, HTMLImageElement | null>;
}

async function loadAssets(input: VideoInput): Promise<Assets> {
  const homes = [...input.cards.map((c) => c.home), ...input.more];
  const photos = new Map<string, HTMLImageElement | null>();
  const [logo] = await Promise.all([
    loadImage("/assets/logo-negative.svg"),
    ...homes.map(async (h) => {
      if (h.img && !photos.has(h.img)) photos.set(h.img, await loadImage(photoUrl(h.img)));
    }),
  ]);
  return { logo, photos };
}

/* ------------------------------------------------------------------ drawing helpers */

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(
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
function wrap(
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

function chip(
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
function photo(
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

function check(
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

/** Deterministic pseudo-random numbers for the dots on the map. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Dot {
  x: number;
  y: number;
  appear: number;
  town: string;
}

function mapDots(places: VideoPlace[], box: { x: number; y: number; w: number; h: number }) {
  if (!places.length)
    return { dots: [] as Dot[], pos: new Map<string, { x: number; y: number }>() };
  const lats = places.map((p) => p.lat);
  const lngs = places.map((p) => p.lng);
  const [la0, la1] = [Math.min(...lats), Math.max(...lats)];
  const [lo0, lo1] = [Math.min(...lngs), Math.max(...lngs)];
  const k = Math.cos(((la0 + la1) / 2) * (Math.PI / 180));
  const spanX = Math.max(0.01, (lo1 - lo0) * k);
  const spanY = Math.max(0.01, la1 - la0);
  const scale = Math.min(box.w / spanX, box.h / spanY) * 0.86;
  const ox = box.x + (box.w - spanX * scale) / 2;
  const oy = box.y + (box.h - spanY * scale) / 2;
  const pos = new Map<string, { x: number; y: number }>();
  const dots: Dot[] = [];
  const r = rand(7);
  for (const p of places) {
    const x = ox + (p.lng - lo0) * k * scale;
    const y = oy + (la1 - p.lat) * scale;
    pos.set(p.name, { x, y });
    const n = Math.max(2, Math.round(Math.sqrt(p.homes) * 3));
    const spread = 10 + Math.sqrt(p.homes) * 3.2;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * spread;
      dots.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, appear: r(), town: p.name });
    }
  }
  return { dots, pos };
}

/* ------------------------------------------------------------------ scenes */

const INTRO = 5;
const CARD = 4.5;
const MORE_AT = INTRO + 4 * CARD; // 23
const END_AT = 26.5;

function header(ctx: CanvasRenderingContext2D, a: Assets, H: number, top: number, right?: string) {
  if (a.logo) {
    const h = 46;
    const w = (a.logo.width / a.logo.height) * h;
    ctx.drawImage(a.logo, 60, top, w, h);
  } else text(ctx, "GOLD ESTATES", 60, top + 36, 34, { weight: 700, color: GOLD_HI });
  if (right) text(ctx, right, W - 60, top + 32, 22, { weight: 700, color: MUTED, align: "right" });
  void H;
}

function drawIntro(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const top = H > 1500 ? 150 : 60;
  header(ctx, a, H, top);
  const y0 = top + 150;
  const fade = seg(t, 0.1, 0.7);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(0, (1 - fade) * 30);
  text(ctx, `${fmt(input.total)} nieuwbouwwoningen`, 60, y0, 74, { weight: 700 });
  text(ctx, "gecheckt aan de", 60, y0 + 88, 74, { weight: 300 });
  text(ctx, `${input.region}.`, 60, y0 + 176, 74, { weight: 700, color: GOLD_HI });
  ctx.restore();

  const chipA = seg(t, 0.6, 1.1);
  ctx.save();
  ctx.globalAlpha = chipA;
  const shown = Math.round(input.total * seg(t, 0.6, 2.4));
  chip(ctx, `${fmt(shown)} gecheckt`, 60, y0 + 222, { bg: WHITE, color: INK, size: 28 });
  ctx.restore();

  const subA = seg(t, 2.6, 3.2);
  text(ctx, "Dit zijn er 4, van instap tot top.", 60, y0 + 340, 40, {
    weight: 600,
    color: WHITE,
    alpha: subA,
  });

  // Map: the homes appear as dots, then the four picks light up.
  const box = { x: 40, y: y0 + 380, w: W - 80, h: H - (y0 + 380) - (H > 1500 ? 220 : 70) };
  const { dots, pos } = mapDots(input.places, box);
  const grow = seg(t, 0.4, 2.6);
  const pickTowns = new Set(input.cards.map((c) => townLabel(c.home.town)));
  const focus = seg(t, 3.0, 3.8);
  for (const d of dots) {
    if (d.appear > grow) continue;
    const picked = pickTowns.has(townLabel(d.town));
    ctx.beginPath();
    ctx.arc(d.x, d.y, picked && focus > 0 ? 5 + focus * 2 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = picked && focus > 0 ? GOLD_HI : `rgba(255,255,255,${0.55 - focus * 0.35})`;
    ctx.fill();
  }
  for (const [name, p] of pos) {
    const picked = pickTowns.has(townLabel(name));
    const alpha = picked ? 0.55 + focus * 0.45 : 0.45 * (1 - focus) * grow;
    if (alpha <= 0.01) continue;
    text(ctx, townLabel(name), p.x + 16, p.y - 14, picked ? 26 : 20, {
      weight: picked ? 700 : 400,
      color: picked ? WHITE : MUTED,
      alpha,
    });
  }
  text(ctx, "MIDDELLANDSE ZEE", W - 80, box.y + box.h - 10, 20, {
    weight: 700,
    color: "rgba(255,255,255,0.28)",
    align: "right",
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
  const top = H > 1500 ? 150 : 60;
  header(ctx, a, H, top, `${i + 1} VAN 4`);
  const inA = seg(t, 0, 0.45);
  const outA = easeIn((t - (CARD - 0.3)) / 0.3);
  const dx = (1 - inA) * W * 0.6 - outA * W * 0.6;
  ctx.save();
  ctx.translate(dx, 0);
  ctx.globalAlpha = clamp(inA * 1.4) * (1 - outA);

  const x = 48;
  const w = W - 96;
  const y = top + 100;
  const ch = H - y - (H > 1500 ? 240 : 110);
  rr(ctx, x, y, w, ch, 34);
  ctx.fillStyle = INK2;
  ctx.fill();
  const ph = Math.round(ch * 0.5);
  photo(ctx, a.photos.get(h.img), x, y, w, ph, 1.04 + t * 0.022, 34);

  chip(ctx, `📍 ${townLabel(h.town).toUpperCase()}`, x + 24, y + 24, { size: 24 });
  chip(ctx, c.tier.toUpperCase(), x + w - 24, y + 24, {
    size: 24,
    bg: GOLD,
    color: INK,
    align: "right",
  });

  let ty = y + ph + 66;
  ty = wrap(ctx, h.title, x + 36, ty, w - 72, 44, 54, 2, { weight: 700 });
  const facts = [
    h.beds ? `${h.beds} slaapkamer${h.beds === 1 ? "" : "s"}` : "",
    h.m2 ? `${h.m2} m²` : "",
    "nieuwbouw",
  ]
    .filter(Boolean)
    .join(" · ");
  text(ctx, facts, x + 36, ty + 4, 28, { color: MUTED });
  ty += 70;
  const price = Math.round((h.price * seg(t, 0.4, 1.5)) / 100) * 100;
  text(ctx, "vanaf", x + 36, ty + 6, 28, { color: MUTED });
  text(ctx, eur(price), x + 130, ty + 12, 70, { weight: 700, color: GOLD_HI });

  const plusA = seg(t, 1.6, 2.0);
  const noteA = seg(t, 2.2, 2.6);
  const ly = ty + 84;
  ctx.save();
  ctx.globalAlpha *= plusA;
  ctx.translate((1 - plusA) * 40, 0);
  check(ctx, x + 56, ly, 20, GREEN, "check");
  wrap(ctx, c.plus, x + 92, ly + 11, w - 130, 32, 40, 1, { weight: 600 });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= noteA;
  ctx.translate((1 - noteA) * 40, 0);
  check(ctx, x + 56, ly + 64, 20, AMBER, "info");
  wrap(ctx, c.note, x + 92, ly + 75, w - 130, 30, 40, 1, { color: MUTED });
  ctx.restore();

  // Pagination dots.
  for (let d = 0; d < 4; d++) {
    ctx.beginPath();
    ctx.arc(W / 2 - 36 + d * 24, y + ch - 34, 6, 0, Math.PI * 2);
    ctx.fillStyle = d === i ? GOLD_HI : "rgba(255,255,255,0.25)";
    ctx.fill();
  }
  ctx.restore();
  text(
    ctx,
    `Prijzen: gold-estates.com, ${input.date}, zonder belastingen en kosten. Onder voorbehoud.`,
    W / 2,
    H - (H > 1500 ? 170 : 44),
    20,
    {
      color: "rgba(255,255,255,0.45)",
      align: "center",
    },
  );
}

function drawMore(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const top = H > 1500 ? 150 : 60;
  header(ctx, a, H, top);
  const rest = Math.max(0, input.total - input.cards.length);
  const fade = seg(t, 0, 0.5);
  text(ctx, `En nog ${fmt(rest)} op de lijst`, 60, top + 170, 64, { weight: 700, alpha: fade });
  const prices = input.more.map((m) => m.price);
  if (prices.length)
    text(
      ctx,
      `Van ${eur(Math.min(...prices))} tot ${eur(Math.max(...prices))}`,
      60,
      top + 228,
      30,
      {
        color: MUTED,
        alpha: fade,
      },
    );
  const items = input.more.slice(0, 6);
  const cols = 2;
  const gap = 24;
  const cw = (W - 120 - gap) / cols;
  const chh = Math.min(330, (H - top - 300 - (H > 1500 ? 240 : 60)) / 3 - gap);
  items.forEach((m, k) => {
    const p = seg(t, 0.3 + k * 0.18, 0.8 + k * 0.18);
    if (p <= 0) return;
    const cx = 60 + (k % cols) * (cw + gap);
    const cy = top + 280 + Math.floor(k / cols) * (chh + gap);
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(cx + cw / 2, cy + chh / 2);
    ctx.scale(0.9 + p * 0.1, 0.9 + p * 0.1);
    ctx.translate(-(cx + cw / 2), -(cy + chh / 2));
    photo(ctx, a.photos.get(m.img), cx, cy, cw, chh, 1.05, 20);
    const g = ctx.createLinearGradient(0, cy + chh * 0.45, 0, cy + chh);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.75)");
    ctx.save();
    rr(ctx, cx, cy, cw, chh, 20);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(cx, cy, cw, chh);
    ctx.restore();
    text(ctx, townLabel(m.town), cx + 22, cy + chh - 56, 28, { weight: 700 });
    text(ctx, eur(m.price), cx + 22, cy + chh - 20, 30, { weight: 700, color: GOLD_HI });
    ctx.restore();
  });
}

function drawEnd(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const top = H > 1500 ? 150 : 60;
  header(ctx, a, H, top);
  const f = seg(t, 0, 0.6);
  const cy = H / 2 - 120;
  ctx.save();
  ctx.globalAlpha = f;
  ctx.translate(0, (1 - f) * 24);
  text(ctx, "Welke past", 60, cy, 96, { weight: 300 });
  text(ctx, "bij jou?", 60, cy + 108, 96, { weight: 700, color: GOLD_HI });
  text(ctx, "8 korte vragen. Je ziet meteen hoeveel", 60, cy + 200, 36, { color: MUTED });
  text(ctx, "woningen passen. Gratis en vrijblijvend.", 60, cy + 250, 36, { color: MUTED });
  ctx.restore();
  const b = seg(t, 0.6, 1.1);
  const pulse = 1 + Math.sin(Math.max(0, t - 1.2) * 5) * 0.025 * (t > 1.2 ? 1 : 0);
  ctx.save();
  ctx.globalAlpha = b;
  const bw = W - 120;
  const bh = 120;
  const by = cy + 330;
  ctx.translate(60 + bw / 2, by + bh / 2);
  ctx.scale(pulse, pulse);
  rr(ctx, -bw / 2, -bh / 2, bw, bh, 18);
  ctx.fillStyle = GOLD;
  ctx.fill();
  text(ctx, "DOE DE CHECK  →", 0, 14, 40, { weight: 700, color: INK, align: "center" });
  ctx.restore();
  text(ctx, `gold-estates.com · ${input.region}`, W / 2, by + bh + 70, 28, {
    color: MUTED,
    align: "center",
    alpha: b,
  });
}

/** Draws frame t (seconds) of the video. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  ctx.save();
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#16171a");
  bg.addColorStop(1, INK);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (t < INTRO) drawIntro(ctx, t, H, input, a);
  else if (t < MORE_AT) {
    const i = Math.min(3, Math.floor((t - INTRO) / CARD));
    drawCard(ctx, t - INTRO - i * CARD, H, i, input, a);
  } else if (t < END_AT) drawMore(ctx, t - MORE_AT, H, input, a);
  else drawEnd(ctx, t - END_AT, H, input, a);
  // Scene changes: a short fade through black.
  for (const cut of [INTRO, MORE_AT, END_AT]) {
    const d = Math.abs(t - cut);
    if (d < 0.18) {
      ctx.fillStyle = `rgba(17,18,20,${1 - d / 0.18})`;
      ctx.fillRect(0, 0, W, H);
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
  const [t, setT] = useState(0);
  const audio = useRef<AudioContext | null>(null);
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
        if (sound) startSound(0);
      }
      setT(nt);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const stopSound = () => {
    void audio.current?.close();
    audio.current = null;
  };
  const startSound = (from: number) => {
    stopSound();
    const ac = new AudioContext();
    audio.current = ac;
    // Start the loop where the picture is (the music is simple enough to join mid-bar).
    scheduleMusic(ac, ac.destination, ac.currentTime - from, VIDEO_SECONDS);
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
      <div className="absolute bottom-2 right-2 flex gap-1">
        <button
          type="button"
          onClick={toggleSound}
          className="grid h-9 min-w-9 place-items-center rounded-full bg-black/55 px-2 text-[13px] font-semibold text-white hover:bg-black/75"
          aria-label={sound ? "Geluid uit" : "Geluid aan"}
        >
          {sound ? "🔊" : "🔇"}
        </button>
        <button
          type="button"
          onClick={togglePlay}
          className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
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
