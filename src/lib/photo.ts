/**
 * Faster photos: every photo is resized on the fly into three versions and served as WebP
 * from a CDN close to the visitor, instead of the full-size original:
 *   480 px  – cards on phones, favourites
 *   960 px  – cards on large screens, tablets
 *   1600 px – property detail page and full-screen view
 * The browser picks the smallest version that is still sharp (srcset/sizes).
 *
 * Service: wsrv.nl (free, open source, runs on Cloudflare). Nothing is stored twice: the
 * originals stay where they are (PMS storage or the feed). If the service ever fails, the
 * image falls back to the original (see `onError`). To move to Cloudflare Images later,
 * only `resized()` changes.
 */
import type { SyntheticEvent } from "react";

export const PHOTO_WIDTHS = { sm: 480, md: 960, lg: 1600 } as const;

/** Ready-made main photo (db/pms/053, bucket "photo-main", 800 px WebP)? */
const READY = /\/storage\/v1\/object\/public\/photo-main\//;
const READY_WIDTH = 800;

/** The original photo behind a ready-made one (?o=…), or the address itself. */
export function originalPhoto(src: string): string {
  if (!READY.test(src)) return src;
  try {
    return new URL(src).searchParams.get("o") || src;
  } catch {
    return src;
  }
}

const RESIZABLE = /^https?:\/\//i;

/** URL of a resized WebP version of a photo (local or vector files stay as they are). */
export function resized(src: string, width: number): string {
  if (!src || !RESIZABLE.test(src) || /\.svg(\?|$)/i.test(src)) return src;
  return `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=${width}&we&output=webp&q=76`;
}

/** Back to the original photo when the resized one cannot be loaded (once). */
function showOriginal(img: HTMLImageElement, original: string) {
  if (img.dataset["fallback"]) return;
  img.dataset["fallback"] = "1";
  img.removeAttribute("srcset");
  img.src = original;
}
const fallback = (original: string) => (e: SyntheticEvent<HTMLImageElement>) =>
  showOriginal(e.currentTarget, original);

/**
 * A photo that already failed before the page became interactive never reports the error
 * to React: check it once when the element is attached.
 */
const checkLoaded = (original: string) => (img: HTMLImageElement | null) => {
  if (img && img.complete && img.naturalWidth === 0 && img.currentSrc) showOriginal(img, original);
};

/**
 * Props for an <img>: `src`, `srcSet`, `sizes` and the fallback. `sizes` tells the browser
 * how wide the photo is shown (e.g. "(max-width: 700px) 100vw, 400px").
 */
export function photoProps(
  src: string,
  sizes: string,
  widths: readonly number[] = [PHOTO_WIDTHS.sm, PHOTO_WIDTHS.md],
) {
  if (!src || !RESIZABLE.test(src) || /\.svg(\?|$)/i.test(src)) return { src };
  if (READY.test(src)) {
    // Ready-made 800 px file: straight from the storage CDN. Larger screens get the resized
    // original for the widest size only.
    const original = originalPhoto(src);
    const bigger = widths.filter((w) => w > READY_WIDTH);
    return {
      src,
      srcSet: [
        `${src} ${READY_WIDTH}w`,
        ...bigger.map((w) => `${resized(original, w)} ${w}w`),
      ].join(", "),
      sizes,
      onError: fallback(original),
      ref: checkLoaded(original),
    };
  }
  const largest = widths[widths.length - 1] ?? PHOTO_WIDTHS.md;
  return {
    src: resized(src, largest),
    srcSet: widths.map((w) => `${resized(src, w)} ${w}w`).join(", "),
    sizes,
    onError: fallback(src),
    ref: checkLoaded(src),
  };
}

/** Card photos (homepage, listings, similar homes, blog cards). */
export const cardPhoto = (src: string) =>
  photoProps(src, "(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 420px");

/** Large photos (property slider, article cover, hero). */
export const largePhoto = (src: string) =>
  photoProps(src, "(max-width: 900px) 100vw, 75vw", [
    PHOTO_WIDTHS.sm,
    PHOTO_WIDTHS.md,
    PHOTO_WIDTHS.lg,
  ]);

/** Small thumbnails (favourites list). */
export const thumbPhoto = (src: string) => photoProps(src, "120px", [PHOTO_WIDTHS.sm]);
