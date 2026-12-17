// Night render of the campaign videos (.github/workflows/campaign-videos.yml).
//
// For one region questionnaire: 4 social styles × the variants (sets of 4 homes) × 2 formats
// (feed 4:5, reel 9:16). Every frame is drawn by the same code as the PMS player
// (src/components/pms/campaign-video.tsx) in headless Chromium on our own site, so the photos,
// fonts and logo load as in the PMS. Frames go to ffmpeg (H.264, 30 fps) with the music (WAV),
// and each MP4 is stored in the public bucket "campaign-videos" through /api/pms/campaign-video.
//
// Env: SITE (https://gold-estates.com), IMPORT_TOKEN, SLUG, LIMIT (optional: max videos, for a
// small test), ONLY_STYLE (optional).
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const SITE = (process.env.SITE || "https://gold-estates.com").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN || "";
const SLUG = process.env.SLUG || "costa-blanca-noord";
const LIMIT = Number(process.env.LIMIT || 0) || Infinity;
const ONLY = process.env.ONLY_STYLE || "";
const FPS = 30;
const SECONDS = 30;
const STYLES = ["pioneer", "driver", "harmonizer", "analyst"];
const auth = { authorization: `Bearer ${TOKEN}` };

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
const label = new Date().toLocaleDateString("nl-BE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Brussels",
});

async function api(path, init) {
  const res = await fetch(`${SITE}${path}`, init);
  if (!res.ok) throw new Error(`${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const preview = await api(`/api/pms/campaign-video?slug=${SLUG}`, { headers: auth });
console.log(`${preview.region}: ${preview.total} homes, ${preview.variants.length} variants`);

const base = `${SLUG}/${today}`;
const manifest = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
await page.goto(`${SITE}/nl-be/vragenlijst/${SLUG}`, { waitUntil: "load" });
await page.addScriptTag({
  content: readFileSync(new URL("./out/entry.js", import.meta.url), "utf8"),
});
await page.evaluate(() => document.fonts.ready);

// Music once, as WAV.
const wav = await page.evaluate(async () => {
  const blob = await window.__campaignVideo.musicWav(44100);
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000)
    s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
});
writeFileSync("music.wav", Buffer.from(wav, "base64"));

const jobs = [];
for (const style of STYLES) {
  if (ONLY && style !== ONLY) continue;
  preview.variants.forEach((v, i) => {
    for (const ratio of ["4:5", "9:16"])
      jobs.push({
        style,
        v,
        n: i + 1,
        ratio,
        name: `${style}-${i + 1}-${v.key}-${ratio === "4:5" ? "feed" : "reel"}`,
      });
  });
}

let done = 0;
for (const job of jobs) {
  if (done >= LIMIT) break;
  const H = job.ratio === "9:16" ? 1920 : 1350;
  const input = {
    region: preview.region,
    total: preview.total,
    places: preview.places,
    date: label,
  };
  const ok = await page.evaluate(
    async ({ input, homes, pool, style, H, n }) => {
      const cv = window.__campaignVideo;
      const full = cv.variantInput(input, homes, pool, style, cv.LAYOUTS[n - 1]?.key);
      const assets = await cv.loadAssets(full);
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = H;
      window.__job = { full, assets, c, ctx: c.getContext("2d"), H };
      return [...assets.photos.values()].filter(Boolean).length;
    },
    { input, homes: job.v.homes, pool: preview.carousel, style: job.style, H, n: job.n },
  );
  console.log(`${job.name}: ${ok} photos loaded`);

  const out = `${job.name}.mp4`;
  const ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(FPS),
      "-i",
      "-",
      "-i",
      "music.wav",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-shortest",
      "-movflags",
      "+faststart",
      out,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const closed = new Promise((resolve, reject) =>
    ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`)))),
  );
  for (let f = 0; f < FPS * SECONDS; f++) {
    const b64 = await page.evaluate((t) => {
      const j = window.__job;
      window.__campaignVideo.drawFrame(j.ctx, Math.min(t, 29.999), j.H, j.full, j.assets);
      return j.c.toDataURL("image/jpeg", 0.92).slice(23);
    }, f / FPS);
    if (!ff.stdin.write(Buffer.from(b64, "base64")))
      await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await closed;

  const bytes = readFileSync(out);
  const put = await api(
    `/api/pms/campaign-video?name=${encodeURIComponent(`${base}/${job.name}.mp4`)}`,
    {
      method: "PUT",
      headers: { ...auth, "content-type": "video/mp4" },
      body: bytes,
    },
  );
  manifest.push({
    style: job.style,
    variant: job.v.key,
    label: job.v.label,
    ratio: job.ratio,
    url: put.url,
    bytes: put.bytes,
  });
  console.log(`${job.name}: ${(put.bytes / 1e6).toFixed(1)} MB stored`);
  done++;
}
await browser.close();

await api(
  `/api/pms/campaign-video?name=${encodeURIComponent(`${base}/manifest-${ONLY || "all"}.json`)}`,
  {
    method: "PUT",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({ slug: SLUG, date: today, videos: manifest }, null, 2),
  },
);
console.log(`${done} videos rendered; manifest ${base}/manifest-${ONLY || "all"}.json`);
