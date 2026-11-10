/**
 * Turns a photo into an illustrated avatar, entirely in the browser (the photo
 * never leaves the computer). Steps: square crop → smoothing → colour
 * reduction → ink outlines from edge detection.
 */
export type CartoonStyle = "gold" | "colour" | "ink";

export const CARTOON_STYLES: Array<{ id: CartoonStyle; label: string }> = [
  { id: "gold", label: "Goud" },
  { id: "colour", label: "Kleur" },
  { id: "ink", label: "Inkt" },
];

const SIZE = 512;
const INK: [number, number, number] = [17, 18, 20];
/** Gold Estates palette from dark to light (ink, gold-ink, gold, gold-hi, paper). */
const GOLD: Array<[number, number, number]> = [
  [17, 18, 20],
  [115, 100, 58],
  [182, 164, 110],
  [203, 187, 136],
  [246, 245, 242],
];

export async function loadSquare(file: File): Promise<ImageData> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Deze afbeelding kan niet gelezen worden."));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Je browser ondersteunt dit niet.");
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
    return ctx.getImageData(0, 0, SIZE, SIZE);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Separable box blur, applied in place on an RGBA buffer. */
function boxBlur(src: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  const tmp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  const span = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c]!;
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 4 + c] = sum / span;
        const add = Math.min(w - 1, x + r + 1);
        const sub = Math.max(0, x - r);
        sum += src[(y * w + add) * 4 + c]! - src[(y * w + sub) * 4 + c]!;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 4 + c]!;
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 4 + c] = sum / span;
        const add = Math.min(h - 1, y + r + 1);
        const sub = Math.max(0, y - r);
        sum += tmp[(add * w + x) * 4 + c]! - tmp[(sub * w + x) * 4 + c]!;
      }
    }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return out;
}

function luminance(d: Uint8ClampedArray, i: number): number {
  return 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
}

/** Sobel edge strength per pixel (0–255), on a lightly blurred copy. */
function edges(d: Uint8ClampedArray, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = luminance(d, i * 4);
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx =
        -g[i - w - 1]! -
        2 * g[i - 1]! -
        g[i + w - 1]! +
        g[i - w + 1]! +
        2 * g[i + 1]! +
        g[i + w + 1]!;
      const gy =
        -g[i - w - 1]! -
        2 * g[i - w]! -
        g[i - w + 1]! +
        g[i + w - 1]! +
        2 * g[i + w]! +
        g[i + w + 1]!;
      e[i] = Math.min(255, Math.hypot(gx, gy) / 4);
    }
  }
  return e;
}

export function cartoonize(source: ImageData, style: CartoonStyle): ImageData {
  const w = source.width;
  const h = source.height;
  // Smooth twice: flat areas for the "painted" look, a softer copy for the outlines.
  const smooth = boxBlur(boxBlur(source.data, w, h, 3), w, h, 2);
  const edgeSrc = boxBlur(source.data, w, h, 1);
  const edge = edges(edgeSrc, w, h);
  const out = new ImageData(w, h);
  const o = out.data;
  const threshold = style === "ink" ? 22 : 30;

  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    let r: number;
    let g: number;
    let b: number;
    if (style === "gold") {
      const l = luminance(smooth, i) / 255;
      // Slight contrast boost, then pick one of the five palette tones.
      const idx = Math.max(
        0,
        Math.min(GOLD.length - 1, Math.round((l * 1.15 - 0.05) * (GOLD.length - 1))),
      );
      [r, g, b] = GOLD[idx]!;
    } else if (style === "colour") {
      const levels = 5;
      const q = (v: number) => Math.round((v / 255) * (levels - 1)) * (255 / (levels - 1));
      // Posterise and lift saturation a little for a comic feel.
      const l = luminance(smooth, i);
      r = q(l + (smooth[i]! - l) * 1.3);
      g = q(l + (smooth[i + 1]! - l) * 1.3);
      b = q(l + (smooth[i + 2]! - l) * 1.3);
    } else {
      const l = luminance(smooth, i);
      const shade = l < 70 ? 205 : l < 140 ? 228 : 246;
      [r, g, b] = [shade, shade - 1, shade - 4];
    }
    // Ink outline where the edge is strong (soft anti-aliasing just above the threshold).
    const e = edge[p]!;
    const a = e <= threshold ? 0 : Math.min(1, (e - threshold) / 18);
    o[i] = r + (INK[0] - r) * a;
    o[i + 1] = g + (INK[1] - g) * a;
    o[i + 2] = b + (INK[2] - b) * a;
    o[i + 3] = 255;
  }
  return out;
}

export function toDataUrl(img: ImageData): string {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext("2d")?.putImageData(img, 0, 0);
  return canvas.toDataURL("image/webp", 0.9);
}

export async function toWebp(img: ImageData): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext("2d")?.putImageData(img, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Omzetten mislukt."))),
      "image/webp",
      0.9,
    ),
  );
}
