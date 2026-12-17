import type { Listing } from "@/data/gold-estates";
import {
  GOLD,
  GOLD_HI,
  INK,
  MUTED,
  W,
  WHITE,
  FONT,
  chip,
  clamp,
  copyOf,
  drawEnd,
  ease,
  eur,
  fmt,
  header,
  lookOf,
  photo,
  rr,
  seg,
  text,
  townLabel,
  wrap,
  type Assets,
  type VideoInput,
} from "./campaign-video";

/**
 * Ten different video layouts for the same campaign content (Bruno, 17 dec: the ten videos per
 * ad set must look like really different videos, some of them unusual). Every layout shows the
 * style's hook and badge from the first frame and keeps a pulsing button in view; the last
 * seconds are the shared end card. All layouts last 30 s like the map story ("kaart").
 */
export type LayoutKey =
  | "kaart"
  | "carrousel"
  | "feed"
  | "fullscreen"
  | "swipe"
  | "quiz"
  | "teller"
  | "polaroid"
  | "chat"
  | "breaking";

export const LAYOUTS: { key: LayoutKey; label: string }[] = [
  { key: "kaart", label: "Kaart van de kust" },
  { key: "carrousel", label: "Schuivende woningkaarten" },
  { key: "fullscreen", label: "Volledig scherm, snelle wissels" },
  { key: "feed", label: "Scrollende feed" },
  { key: "swipe", label: "Swipen" },
  { key: "quiz", label: "Quiz: welke kies jij?" },
  { key: "teller", label: "Prijsteller" },
  { key: "polaroid", label: "Polaroids op tafel" },
  { key: "chat", label: "WhatsApp met je adviseur" },
  { key: "breaking", label: "Nieuwsflash" },
];

const END_AT = 26.5;

/* ------------------------------------------------------------------ shared pieces */

const safeTop = (H: number) => (H > 1500 ? 150 : 56);
const safeBottom = (H: number) => (H > 1500 ? 230 : 60);
const homesOf = (input: VideoInput): Listing[] => [
  ...input.cards.map((c) => c.home),
  ...input.more,
];
/** Accent that reads on a light background (the driver's black becomes dark gold). */
const accentText = (input: VideoInput) => {
  const a = lookOf(input).accent;
  return a === INK ? "#8a7640" : a;
};
const btnColors = (input: VideoInput) => {
  const l = lookOf(input);
  return l.accent === INK ? { bg: GOLD, fg: INK } : { bg: l.accent, fg: l.onAccent };
};

function bg(ctx: CanvasRenderingContext2D, H: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
}

/** Badge and two-line hook, full strength from frame 0. Returns the y below it. */
function hook(
  ctx: CanvasRenderingContext2D,
  input: VideoInput,
  y: number,
  opts: { dark?: boolean; align?: "left" | "center"; size?: number } = {},
) {
  const l = lookOf(input);
  const [a, b] = l.hook(fmt(input.total));
  const size = opts.size ?? 70;
  const center = opts.align === "center";
  const x = center ? W / 2 : 60;
  ctx.save();
  ctx.font = `700 24px ${FONT}`;
  const bw = ctx.measureText(l.badge).width + 29;
  ctx.restore();
  chip(ctx, l.badge, center ? W / 2 - bw / 2 : 60, y, {
    bg: l.accent === INK && opts.dark ? GOLD : l.accent,
    color: l.accent === INK && opts.dark ? INK : l.onAccent,
    size: 24,
  });
  const al = center ? "center" : "left";
  text(ctx, a, x, y + 42 + size, size, { weight: 800, color: opts.dark ? WHITE : INK, align: al });
  text(ctx, b, x, y + 42 + size * 2.02, size * 0.86, {
    weight: 800,
    color: opts.dark ? (l.accent === INK ? GOLD_HI : WHITE) : accentText(input),
    align: al,
  });
  return y + 42 + size * 2.02 + 26;
}

/** The style's button, breathing (like the example Bruno sent). */
function pulseButton(
  ctx: CanvasRenderingContext2D,
  input: VideoInput,
  t: number,
  cx: number,
  cy: number,
  w: number,
  h = 104,
) {
  const { bg: b, fg } = btnColors(input);
  const p = 1 + 0.045 * Math.sin(t * Math.PI * 2.4);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(p, p);
  // Glow ring.
  ctx.globalAlpha = 0.25 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2.4));
  rr(ctx, -w / 2 - 12, -h / 2 - 12, w + 24, h + 24, (h + 24) / 2);
  ctx.fillStyle = b;
  ctx.fill();
  ctx.globalAlpha = 1;
  rr(ctx, -w / 2, -h / 2, w, h, h / 2);
  ctx.fillStyle = b;
  ctx.fill();
  text(ctx, copyOf(input).button, 0, 13, 36, { weight: 800, color: fg, align: "center" });
  ctx.restore();
}

function disclaimer(ctx: CanvasRenderingContext2D, input: VideoInput, H: number, color: string) {
  text(
    ctx,
    `Prijzen: gold-estates.com, ${input.date}, zonder belastingen en kosten. Onder voorbehoud.`,
    W / 2,
    H - safeBottom(H) + 30,
    20,
    { color, align: "center" },
  );
}

/** White card with photo, town, price and title. */
function homeCard(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  h: Listing,
  x: number,
  y: number,
  w: number,
  hgt: number,
  input: VideoInput,
  zoom = 1.04,
) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.16)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rr(ctx, x, y, w, hgt, 22);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.restore();
  const ph = hgt * 0.58;
  ctx.save();
  rr(ctx, x, y, w, hgt, 22);
  ctx.clip();
  photo(ctx, a.photos.get(h.img), x, y, w, ph, zoom, 0);
  ctx.restore();
  // Text scales with the card, but always fits under the photo.
  const s = Math.min(w / 420, (hgt - ph) / 185);
  text(ctx, townLabel(h.town).toUpperCase(), x + 24 * s, y + ph + 44 * s, 22 * s, {
    weight: 700,
    color: accentText(input),
  });
  text(ctx, eur(h.price), x + 24 * s, y + ph + 98 * s, 46 * s, { weight: 800, color: INK });
  wrap(ctx, h.title, x + 24 * s, y + ph + 140 * s, w - 48 * s, 22 * s, 28 * s, 2, {
    color: "#4a4740",
  });
}

const facts = (h: Listing) =>
  [h.beds ? `${h.beds} slpk` : "", h.m2 ? `${h.m2} m²` : "", "nieuwbouw"]
    .filter(Boolean)
    .join("  ·  ");

/* ------------------------------------------------------------------ 1. carrousel */

function carrousel(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const l = lookOf(input);
  bg(ctx, H, l.bg);
  const top = safeTop(H);
  header(ctx, a, top, true, input.region.toUpperCase());
  const y = hook(ctx, input, top + 90, { align: "center" });
  text(ctx, l.sub, W / 2, y + 20, 30, { color: "#4a4740", align: "center" });
  pulseButton(ctx, input, t, W / 2, y + 110, 720);
  const homes = homesOf(input).slice(0, 8);
  const cw = H > 1500 ? 470 : 400;
  const ch = H > 1500 ? 700 : 560;
  const gap = 34;
  const total = homes.length * (cw + gap);
  const cy = y + 200 + (H > 1500 ? 90 : 0);
  const off = (t * 150) % total;
  for (let k = -1; k <= homes.length + 1; k++) {
    const x = k * (cw + gap) - off + 40;
    if (x > W || x + cw < 0) continue;
    const h = homes[((k % homes.length) + homes.length) % homes.length]!;
    homeCard(ctx, a, h, x, cy, cw, ch, input);
  }
  text(
    ctx,
    `${fmt(input.total)} nieuwbouwwoningen aan de ${input.region}`,
    W / 2,
    cy + ch + 70,
    28,
    {
      weight: 700,
      color: INK,
      align: "center",
    },
  );
  disclaimer(ctx, input, H, "#8a8577");
}

/* ------------------------------------------------------------------ 2. feed */

function feed(ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) {
  const l = lookOf(input);
  bg(ctx, H, "#eceae5");
  const top = safeTop(H);
  const homes = homesOf(input).slice(0, 9);
  const rowH = 300;
  const listTop = top + 330;
  const off = t * 110;
  // Rows scroll up behind the fixed header.
  homes.concat(homes).forEach((h, k) => {
    const y = listTop + k * (rowH + 24) - off;
    if (y > H || y + rowH < listTop - rowH) return;
    ctx.save();
    rr(ctx, 40, y, W - 80, rowH, 20);
    ctx.fillStyle = WHITE;
    ctx.fill();
    ctx.restore();
    photo(ctx, a.photos.get(h.img), 40, y, 380, rowH, 1.05, 20);
    text(ctx, townLabel(h.town).toUpperCase(), 450, y + 62, 24, {
      weight: 700,
      color: accentText(input),
    });
    text(ctx, eur(h.price), 450, y + 128, 54, { weight: 800, color: INK });
    text(ctx, facts(h), 450, y + 178, 26, { color: "#4a4740" });
    wrap(ctx, h.title, 450, y + 228, W - 530, 24, 30, 2, { color: "#6b6658" });
  });
  // Fixed header.
  ctx.fillStyle = l.bg;
  ctx.fillRect(0, 0, W, listTop - 20);
  header(ctx, a, top, true);
  hook(ctx, input, top + 80, { size: 64 });
  // Sticky button bar.
  const by = H - safeBottom(H) - 110;
  const g = ctx.createLinearGradient(0, by - 120, 0, by + 40);
  g.addColorStop(0, "rgba(236,234,229,0)");
  g.addColorStop(1, "rgba(236,234,229,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, by - 120, W, H - by + 120);
  pulseButton(ctx, input, t, W / 2, by + 20, W - 160);
  disclaimer(ctx, input, H, "#8a8577");
}

/* ------------------------------------------------------------------ 3. fullscreen */

function fullscreen(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const top = safeTop(H);
  const cards = input.cards;
  const SCENE = 4.5;
  const flashAt = SCENE * 4;
  if (t < flashAt) {
    const i = Math.min(3, Math.floor(t / SCENE));
    const lt = t - i * SCENE;
    const h = cards[i]!.home;
    photo(ctx, a.photos.get(h.img), 0, 0, W, H, 1.12 - lt * 0.02, 0);
    const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.85)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createLinearGradient(0, 0, 0, H * 0.45);
    g2.addColorStop(0, "rgba(0,0,0,0.78)");
    g2.addColorStop(0.6, "rgba(0,0,0,0.45)");
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H * 0.45);
    // Story bars.
    for (let k = 0; k < 4; k++) {
      const x = 40 + k * ((W - 80) / 4);
      const w = (W - 80) / 4 - 10;
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x, top - 24, w, 6);
      ctx.fillStyle = WHITE;
      ctx.fillRect(x, top - 24, w * (k < i ? 1 : k === i ? clamp(lt / SCENE) : 0), 6);
    }
    header(ctx, a, top, false);
    if (i === 0) hook(ctx, input, top + 90, { dark: true, size: 78 });
    else
      chip(ctx, lookOf(input).badge, 60, top + 90, {
        bg: lookOf(input).accent,
        color: lookOf(input).onAccent,
      });
    const f = seg(lt, 0.1, 0.6);
    ctx.save();
    ctx.globalAlpha = f;
    ctx.translate((1 - f) * -60, 0);
    const by = H - safeBottom(H) - 200;
    text(
      ctx,
      `${cards[i]!.tier.toUpperCase()} · ${townLabel(h.town).toUpperCase()}`,
      60,
      by - 130,
      28,
      {
        weight: 700,
        color: GOLD_HI,
      },
    );
    text(ctx, eur(h.price), 60, by - 30, 110, { weight: 800 });
    text(ctx, cards[i]!.plus, 60, by + 30, 34, { weight: 600, color: WHITE });
    ctx.restore();
    pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
    return;
  }
  // Fast flashes of more homes with a running count.
  const more = input.more.length ? input.more : cards.map((c) => c.home);
  const k = Math.floor((t - flashAt) / 0.7);
  const h = more[k % more.length]!;
  photo(ctx, a.photos.get(h.img), 0, 0, W, H, 1.06, 0);
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillRect(0, 0, W, H);
  header(ctx, a, top, false);
  const n = Math.round(input.total * seg(t, flashAt, END_AT - 1));
  text(ctx, fmt(n), W / 2, H / 2 - 20, 220, { weight: 800, align: "center" });
  text(ctx, `woningen aan de ${input.region}`, W / 2, H / 2 + 60, 40, {
    weight: 700,
    align: "center",
  });
  text(ctx, `${townLabel(h.town)} · ${eur(h.price)}`, W / 2, H / 2 + 130, 32, {
    color: MUTED,
    align: "center",
  });
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
}

/* ------------------------------------------------------------------ 4. swipe */

function swipe(ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) {
  const l = lookOf(input);
  bg(ctx, H, l.bg);
  const top = safeTop(H);
  header(ctx, a, top, true);
  const y = hook(ctx, input, top + 80, { size: 64 });
  const homes = homesOf(input).slice(0, 10);
  const STEP = 2.6;
  const idx = Math.floor(t / STEP);
  const lt = t - idx * STEP;
  const cw = W - 200;
  const ch = H - y - safeBottom(H) - 250;
  const cx = 100;
  const cy = y + 30;
  // Next cards underneath.
  for (let k = 2; k >= 1; k--) {
    const h = homes[(idx + k) % homes.length]!;
    ctx.save();
    ctx.translate(W / 2, cy + ch / 2);
    ctx.scale(1 - k * 0.04, 1 - k * 0.04);
    ctx.translate(-W / 2, -(cy + ch / 2) + k * 26);
    if (k === 1) homeCard(ctx, a, h, cx, cy, cw, ch, input);
    else {
      rr(ctx, cx, cy, cw, ch, 22);
      ctx.fillStyle = "#f4f1ea";
      ctx.fill();
    }
    ctx.restore();
  }
  // Top card swipes: right (saved) on even, left on odd.
  const h = homes[idx % homes.length]!;
  const dir = idx % 3 === 2 ? -1 : 1;
  const m = ease(clamp((lt - 1.7) / 0.8));
  ctx.save();
  ctx.translate(W / 2 + dir * m * W * 1.1, cy + ch / 2);
  ctx.rotate(dir * m * 0.35);
  ctx.translate(-W / 2, -(cy + ch / 2));
  homeCard(ctx, a, h, cx, cy, cw, ch, input);
  const stamp = clamp((lt - 1.1) / 0.4);
  if (stamp > 0) {
    ctx.save();
    ctx.globalAlpha = stamp;
    ctx.translate(dir > 0 ? cx + 70 : cx + cw - 70, cy + 110);
    ctx.rotate(dir > 0 ? -0.25 : 0.25);
    ctx.lineWidth = 8;
    ctx.strokeStyle = dir > 0 ? "#2f9e5b" : "#c33d2e";
    ctx.font = `900 54px ${FONT}`;
    const s = dir > 0 ? "♥ BEWAARD" : "VOLGENDE";
    const sw = ctx.measureText(s).width + 40;
    ctx.strokeRect(dir > 0 ? 0 : -sw, -50, sw, 80);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.textAlign = dir > 0 ? "left" : "right";
    ctx.fillText(s, dir > 0 ? 20 : -20, 12);
    ctx.restore();
  }
  ctx.restore();
  const saved = Math.floor((idx + 1) * (2 / 3));
  text(
    ctx,
    `♥ ${saved} bewaard  ·  swipe door ${fmt(input.total)} woningen`,
    W / 2,
    cy + ch + 70,
    28,
    {
      weight: 700,
      color: accentText(input),
      align: "center",
    },
  );
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
}

/* ------------------------------------------------------------------ 5. quiz */

function quiz(ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) {
  const l = lookOf(input);
  bg(ctx, H, l.bg);
  const top = safeTop(H);
  header(ctx, a, top, true);
  const y = hook(ctx, input, top + 80, { size: 60 });
  const round = t < 13 ? 0 : 1;
  const rt = t - round * 13;
  const pool = homesOf(input);
  const homes =
    pool.slice(round * 4, round * 4 + 4).length === 4
      ? pool.slice(round * 4, round * 4 + 4)
      : pool.slice(0, 4);
  text(ctx, round === 0 ? "Welke kies jij?" : "En deze?", 60, y + 46, 44, {
    weight: 800,
    color: INK,
  });
  // Timer ring.
  const left = clamp(1 - rt / 5);
  const rx = W - 110;
  const ry = y + 28;
  ctx.save();
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(0,0,0,0.1)";
  ctx.beginPath();
  ctx.arc(rx, ry, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = accentText(input);
  ctx.beginPath();
  ctx.arc(rx, ry, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
  ctx.stroke();
  ctx.restore();
  text(ctx, `${Math.ceil(left * 5)}`, rx, ry + 16, 44, {
    weight: 800,
    color: INK,
    align: "center",
  });
  const gy = y + 90;
  const gap = 20;
  const gw = (W - 120 - gap) / 2;
  const gh = (H - gy - safeBottom(H) - 200 - gap) / 2;
  homes.forEach((h, k) => {
    const x = 60 + (k % 2) * (gw + gap);
    const yy = gy + Math.floor(k / 2) * (gh + gap);
    // Round 1 is on screen from frame 0; round 2 pops in.
    const pop = round === 0 ? 1 : seg(rt, 0.1 + k * 0.12, 0.5 + k * 0.12);
    ctx.save();
    ctx.translate(x + gw / 2, yy + gh / 2);
    ctx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
    ctx.translate(-(x + gw / 2), -(yy + gh / 2));
    ctx.globalAlpha = pop;
    photo(ctx, a.photos.get(h.img), x, yy, gw, gh, 1.05, 18);
    ctx.beginPath();
    ctx.arc(x + 50, yy + 50, 32, 0, Math.PI * 2);
    ctx.fillStyle = btnColors(input).bg;
    ctx.fill();
    text(ctx, "ABCD"[k]!, x + 50, yy + 63, 36, {
      weight: 800,
      color: btnColors(input).fg,
      align: "center",
    });
    // Reveal price after the timer.
    const rev = seg(rt, 5.2 + k * 0.6, 5.6 + k * 0.6);
    if (rev > 0) {
      ctx.globalAlpha = pop * rev;
      ctx.fillStyle = "rgba(17,18,20,0.82)";
      ctx.fillRect(x, yy + gh - 110, gw, 110);
      text(ctx, eur(h.price), x + 24, yy + gh - 50, 40, { weight: 800 });
      text(ctx, townLabel(h.town), x + 24, yy + gh - 16, 24, { color: GOLD_HI, weight: 700 });
    }
    ctx.restore();
  });
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
}

/* ------------------------------------------------------------------ 6. teller */

function teller(ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) {
  bg(ctx, H, INK);
  const top = safeTop(H);
  header(ctx, a, top, false);
  const y = hook(ctx, input, top + 80, { dark: true, size: 64 });
  const SCENE = 5.4;
  const cards = input.cards;
  const i = Math.min(3, Math.floor(t / SCENE));
  const lt = t - i * SCENE;
  const h = cards[i]!.home;
  const r = H > 1500 ? 240 : 190;
  const cy = y + 40 + r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, cy, r, 0, Math.PI * 2);
  ctx.clip();
  photo(ctx, a.photos.get(h.img), W / 2 - r, cy - r, r * 2, r * 2, 1.1 - lt * 0.015, 0);
  ctx.restore();
  ctx.save();
  ctx.lineWidth = 8;
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(W / 2, cy, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * seg(lt, 0, 1.4));
  ctx.stroke();
  ctx.restore();
  // Odometer: digits roll up to the price.
  // The first home starts from 60 % so frame 0 already shows a believable price.
  const from = t < 1.8 ? 0.6 : 0;
  const v = Math.round((h.price * (from + (1 - from) * seg(lt, 0.2, 1.8))) / 50) * 50;
  text(ctx, eur(v), W / 2, cy + r + 140, 120, { weight: 800, align: "center", color: WHITE });
  text(ctx, `${townLabel(h.town)}  ·  ${facts(h)}`, W / 2, cy + r + 200, 32, {
    color: GOLD_HI,
    align: "center",
    weight: 600,
  });
  // Bars: all four prices side by side.
  const max = Math.max(...cards.map((c) => c.home.price));
  const by = cy + r + 260;
  const bh = H - by - safeBottom(H) - 190;
  cards.forEach((c, k) => {
    const bw = (W - 200) / 4;
    const x = 100 + k * bw + 14;
    const hh =
      Math.max(8, (bh * c.home.price) / max) * (k <= i ? seg(k < i ? 9 : lt, 0.2, 1.8) : 0);
    ctx.fillStyle = k === i ? GOLD : "rgba(203,187,136,0.35)";
    ctx.fillRect(x, by + bh - hh, bw - 28, hh);
    text(ctx, townLabel(c.home.town), x + (bw - 28) / 2, by + bh + 34, 20, {
      color: MUTED,
      align: "center",
    });
  });
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
  text(
    ctx,
    `Prijzen: gold-estates.com, ${input.date}, zonder belastingen en kosten.`,
    W / 2,
    H - safeBottom(H) + 30,
    20,
    {
      color: "rgba(255,255,255,0.5)",
      align: "center",
    },
  );
}

/* ------------------------------------------------------------------ 7. polaroid */

function polaroid(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  bg(ctx, H, "#e8dfcf");
  // Linen texture.
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = "#6b5a3a";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
  ctx.restore();
  const top = safeTop(H);
  header(ctx, a, top, true);
  const y = hook(ctx, input, top + 80, { size: 64 });
  const homes = homesOf(input).slice(0, 7);
  const area = { y: y + 20, h: H - y - safeBottom(H) - 220 };
  const pw = H > 1500 ? 620 : 520;
  const phh = pw * 1.12;
  homes.forEach((h, k) => {
    // The first polaroid already lies on the table at frame 0.
    const at = k === 0 ? -1 : 0.3 + k * 3.4;
    const p = clamp((t - at) / 0.55);
    if (p <= 0) return;
    const rnd = Math.sin(k * 12.9898) * 0.5;
    const x = W / 2 + rnd * 260 - pw / 2;
    const yy = area.y + area.h / 2 - phh / 2 + Math.cos(k * 7.1) * 50;
    const sc = 1.35 - 0.35 * ease(p);
    ctx.save();
    ctx.globalAlpha = clamp(p * 2);
    ctx.translate(x + pw / 2, yy + phh / 2);
    ctx.rotate(rnd * 0.3);
    ctx.scale(sc, sc);
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 30 * sc;
    ctx.shadowOffsetY = 14 * sc;
    ctx.fillStyle = "#fdfcf8";
    ctx.fillRect(-pw / 2, -phh / 2, pw, phh);
    ctx.shadowColor = "transparent";
    photo(ctx, a.photos.get(h.img), -pw / 2 + 26, -phh / 2 + 26, pw - 52, pw - 52, 1.04, 0);
    ctx.font = `italic 600 ${Math.round(pw / 15)}px Georgia, "Times New Roman", serif`;
    ctx.fillStyle = "#2b2a28";
    ctx.textAlign = "center";
    ctx.fillText(`${townLabel(h.town)} · ${eur(h.price)}`, 0, phh / 2 - pw * 0.08);
    ctx.restore();
  });
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
  disclaimer(ctx, input, H, "#7a705e");
}

/* ------------------------------------------------------------------ 8. chat */

function chat(ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) {
  const l = lookOf(input);
  bg(ctx, H, l.bg);
  const top = safeTop(H);
  const y = hook(ctx, input, top, { size: 60, align: "center" });
  // Phone.
  const px = 120;
  const py = y + 10;
  const pw = W - 240;
  const ph = H - py - safeBottom(H) - 150;
  ctx.save();
  rr(ctx, px, py, pw, ph, 48);
  ctx.fillStyle = "#111";
  ctx.fill();
  rr(ctx, px + 14, py + 14, pw - 28, ph - 28, 38);
  ctx.fillStyle = "#e9e4dc";
  ctx.fill();
  ctx.clip();
  // Chat header.
  ctx.fillStyle = "#1f5c4c";
  ctx.fillRect(px, py, pw, 130);
  ctx.beginPath();
  ctx.arc(px + 80, py + 80, 34, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  text(ctx, "GE", px + 80, py + 92, 28, { weight: 800, color: INK, align: "center" });
  text(ctx, "Je vaste adviseur", px + 132, py + 76, 30, { weight: 700 });
  text(ctx, "Gold Estates | International Investments", px + 132, py + 110, 20, {
    color: "rgba(255,255,255,0.75)",
  });
  // Messages.
  const cards = input.cards;
  type Msg = { at: number; me?: boolean; text?: string; home?: Listing };
  const msgs: Msg[] = [
    {
      at: -0.5,
      text: `Hallo! Ik zocht ${fmt(input.total)} woningen aan de ${input.region} voor je uit.`,
    },
    { at: 2.4, text: l.sub },
    { at: 4.2, home: cards[0]!.home },
    { at: 7.4, me: true, text: "Mooi! En iets groter?" },
    { at: 9.2, home: cards[1]!.home },
    { at: 12.4, home: cards[2]!.home },
    { at: 15.6, me: true, text: "Wauw. En de top van de kust?" },
    { at: 17.4, home: cards[3]!.home },
    { at: 21, text: "Doe de check: 8 korte vragen, dan stuur ik je selectie." },
  ];
  const inner = { x: px + 34, w: pw - 68 };
  const heights = msgs.map((m) => (m.home ? 470 : 120));
  let shownH = 0;
  msgs.forEach((m, k) => {
    if (t >= m.at) shownH += heights[k]! + 20;
  });
  const viewTop = py + 150;
  const viewH = ph - 170;
  let yy = viewTop + Math.min(0, viewH - shownH);
  msgs.forEach((m, k) => {
    if (t < m.at) {
      if (t > m.at - 1.2 && !m.me && msgs.slice(0, k).every((x) => t >= x.at)) {
        // Typing dots.
        rr(ctx, inner.x, yy, 130, 70, 30);
        ctx.fillStyle = WHITE;
        ctx.fill();
        for (let d = 0; d < 3; d++) {
          ctx.beginPath();
          ctx.arc(inner.x + 38 + d * 28, yy + 35 + Math.sin(t * 9 + d) * 5, 8, 0, Math.PI * 2);
          ctx.fillStyle = "#999";
          ctx.fill();
        }
      }
      return;
    }
    const f = seg(t, m.at, m.at + 0.3);
    ctx.save();
    ctx.globalAlpha = f;
    const bw = m.home ? inner.w * 0.82 : inner.w * 0.78;
    const bx = m.me ? inner.x + inner.w - bw : inner.x;
    rr(ctx, bx, yy, bw, heights[k]!, 26);
    ctx.fillStyle = m.me ? "#d9fdd3" : WHITE;
    ctx.fill();
    if (m.home) {
      photo(ctx, a.photos.get(m.home.img), bx + 12, yy + 12, bw - 24, 300, 1.04, 18);
      text(ctx, `${townLabel(m.home.town)} · ${facts(m.home)}`, bx + 28, yy + 360, 24, {
        color: "#4a4740",
        weight: 600,
      });
      text(ctx, `vanaf ${eur(m.home.price)}`, bx + 28, yy + 420, 40, { weight: 800, color: INK });
    } else {
      wrap(ctx, m.text!, bx + 28, yy + 50, bw - 56, 28, 36, 2, { color: INK });
    }
    ctx.restore();
    yy += heights[k]! + 20;
  });
  ctx.restore();
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 70, W - 160, 96);
}

/* ------------------------------------------------------------------ 9. breaking */

function breaking(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  const l = lookOf(input);
  const red = l.accent === INK ? "#b8902f" : l.accent;
  bg(ctx, H, "#0e1116");
  const top = safeTop(H);
  // Main picture with "LIVE".
  const SCENE = 5.2;
  const cards = input.cards;
  const i = Math.min(3, Math.floor(t / SCENE));
  const lt = t - i * SCENE;
  const h = cards[i]!.home;
  const py = top + 300;
  const ph = H - py - safeBottom(H) - 300;
  photo(ctx, a.photos.get(h.img), 0, py, W, ph, 1.08 + lt * 0.02, 0);
  // Top banner.
  ctx.fillStyle = red;
  ctx.fillRect(0, top - 10, W, 96);
  const [h1, h2] = l.hook(fmt(input.total));
  text(ctx, l.badge, 40, top + 54, 40, { weight: 900, color: l.accent === INK ? INK : WHITE });
  ctx.save();
  ctx.font = `900 40px ${FONT}`;
  const bw = ctx.measureText(l.badge).width;
  ctx.restore();
  text(ctx, input.region.toUpperCase(), 40 + bw + 30, top + 52, 30, {
    weight: 700,
    color: l.accent === INK ? INK : "rgba(255,255,255,0.85)",
  });
  text(ctx, h1, 40, top + 160, 64, { weight: 900 });
  text(ctx, h2, 40, top + 234, 56, { weight: 900, color: l.accent === INK ? GOLD_HI : WHITE });
  // LIVE dot.
  ctx.beginPath();
  ctx.arc(70, py + 50, 12, 0, Math.PI * 2);
  ctx.fillStyle = Math.sin(t * 8) > 0 ? "#ff3b30" : "#7a1d18";
  ctx.fill();
  text(ctx, "LIVE AANBOD", 92, py + 60, 26, { weight: 800 });
  // Lower third.
  const ly = py + ph - 150;
  const s = seg(lt, 0, 0.4);
  ctx.fillStyle = "rgba(14,17,22,0.9)";
  ctx.fillRect(0, ly, W * s, 150);
  ctx.fillStyle = red;
  ctx.fillRect(0, ly, 16, 150);
  text(ctx, `${townLabel(h.town).toUpperCase()}  ·  ${cards[i]!.tier}`, 50, ly + 52, 28, {
    weight: 700,
    color: GOLD_HI,
    alpha: s,
  });
  text(ctx, `Nieuwbouw vanaf ${eur(h.price)}`, 50, ly + 116, 52, { weight: 800, alpha: s });
  // Ticker.
  const ty = py + ph;
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, ty, W, 76);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, ty, W, 76);
  ctx.clip();
  const items = homesOf(input)
    .map((m) => `${townLabel(m.town)} ${eur(m.price)}`)
    .join("   ●   ");
  ctx.font = `700 32px ${FONT}`;
  const tw = ctx.measureText(items + "   ●   ").width;
  const off = (t * 180) % tw;
  ctx.fillStyle = INK;
  ctx.fillText(items + "   ●   " + items, -off, ty + 50);
  ctx.restore();
  pulseButton(ctx, input, t, W / 2, H - safeBottom(H) - 100, W - 160, 96);
  text(
    ctx,
    `Prijzen: gold-estates.com, ${input.date}, zonder belastingen en kosten.`,
    W / 2,
    H - safeBottom(H) + 30,
    20,
    {
      color: "rgba(255,255,255,0.5)",
      align: "center",
    },
  );
}

/* ------------------------------------------------------------------ dispatch */

const DRAW: Record<
  Exclude<LayoutKey, "kaart">,
  (ctx: CanvasRenderingContext2D, t: number, H: number, input: VideoInput, a: Assets) => void
> = { carrousel, feed, fullscreen, swipe, quiz, teller, polaroid, chat, breaking };

/** Draws frame t of a non-map layout; the last seconds are the shared end card. */
export function drawLayout(
  ctx: CanvasRenderingContext2D,
  t: number,
  H: number,
  input: VideoInput,
  a: Assets,
) {
  ctx.save();
  if (t < END_AT) DRAW[input.layout as Exclude<LayoutKey, "kaart">](ctx, t, H, input, a);
  else drawEnd(ctx, t - END_AT, H, input, a);
  const d = t - END_AT;
  if (d > -0.25 && d < 0.25) {
    const k = (d + 0.25) / 0.5;
    ctx.fillStyle = GOLD;
    ctx.fillRect(W * (k * 2 - 1), 0, W, H);
  }
  ctx.restore();
}
