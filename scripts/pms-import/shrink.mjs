/**
 * Makes a stored photo smaller: at most 1600 px on the longest side, same format
 * (JPEG/WebP/PNG), so the file name and its extension stay correct. Returns null when the
 * photo is already small enough (nothing to upload) or cannot be read.
 */
import sharp from "sharp";

export const MAX_SIDE = 1600;
const SMALL_ENOUGH = 450 * 1024;

export async function shrink(buffer) {
  let meta;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    return null;
  }
  const side = Math.max(meta.width ?? 0, meta.height ?? 0);
  if (!side || (meta.pages ?? 1) > 1) return null; // unreadable or animated
  if (side <= MAX_SIDE && buffer.length <= SMALL_ENOUGH) return null;
  const img = sharp(buffer)
    .rotate() // apply the camera's rotation flag
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true });
  let out;
  let type;
  if (meta.format === "png") {
    out = await img.png({ compressionLevel: 9, palette: meta.hasAlpha !== true }).toBuffer();
    type = "image/png";
  } else if (meta.format === "webp") {
    out = await img.webp({ quality: 80 }).toBuffer();
    type = "image/webp";
  } else if (meta.format === "jpeg") {
    out = await img.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    type = "image/jpeg";
  } else {
    return null;
  }
  return out.length < buffer.length ? { buffer: out, type } : null;
}
