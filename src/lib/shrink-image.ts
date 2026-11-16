/**
 * Photos uploaded in the PMS are made smaller in the browser before they are stored:
 * at most 1600 px on the longest side, saved as WebP (JPEG where the browser cannot write
 * WebP). A 6 MB phone photo becomes roughly 200–400 KB, so storage stays small and pages
 * load fast. The website shows at most 1600 px anyway (see photo.ts).
 *
 * Animated GIFs and SVGs stay as they are. If the browser cannot read the photo, or the
 * result would not be smaller, the original is uploaded.
 */
export const MAX_SIDE = 1600;
const QUALITY = 0.82;

export type ShrunkImage = { blob: Blob; type: string; ext: string };

function original(file: File): ShrunkImage {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  return { blob: file, type: file.type || "image/jpeg", ext };
}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

export async function shrinkImage(file: File, maxSide = MAX_SIDE): Promise<ShrunkImage> {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/i.test(file.type)) return original(file);
  let bitmap: ImageBitmap;
  try {
    // Phone photos are often stored sideways with a rotation flag: apply it.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return original(file);
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original(file);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);

    let blob = await toBlob(canvas, "image/webp");
    let type = "image/webp";
    let ext = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob(canvas, "image/jpeg");
      type = "image/jpeg";
      ext = "jpg";
    }
    if (!blob) return original(file);
    // Already small and not resized: keep the original if it is smaller.
    if (scale === 1 && blob.size >= file.size) return original(file);
    return { blob, type, ext };
  } finally {
    bitmap.close();
  }
}
