#!/usr/bin/env node
/**
 * Puts the articles from data/posts.json (made by scrape.mjs) into the PMS blog:
 * 1. photos: downloaded from the old site and uploaded to the blog-images bucket (once);
 * 2. articles: published, with every language, the old addresses kept for redirects.
 * Runs in GitHub Actions (mode "blog"). Env: SITE_URL, IMPORT_TOKEN. Safe to run again.
 */
import { readFileSync } from "node:fs";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.IMPORT_TOKEN ?? "";
if (!SITE_URL || TOKEN.length < 24) throw new Error("SITE_URL and IMPORT_TOKEN are required.");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

async function api(body) {
  const res = await fetch(`${SITE_URL}/api/pms/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${body.action} failed (${res.status}): ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const posts = JSON.parse(readFileSync(new URL("./data/posts.json", import.meta.url), "utf8"));
const images = new Map();
for (const p of posts) for (const [path, src] of Object.entries(p.images)) images.set(path, src);
console.log(`${posts.length} articles, ${images.size} photos.`);

// 1. Photos
let publicBase = "";
let uploaded = 0;
let missing = 0;
const paths = [...images.keys()];
for (let i = 0; i < paths.length; i += 50) {
  const r = await api({ action: "blog_upload_urls", paths: paths.slice(i, i + 50) });
  publicBase = r.publicBase;
  for (const u of r.uploads) {
    const src = images.get(u.path);
    try {
      const img = await fetch(src, { headers: { "User-Agent": UA } });
      if (!img.ok) throw new Error(`HTTP ${img.status}`);
      const body = Buffer.from(await img.arrayBuffer());
      const put = await fetch(u.url, {
        method: "PUT",
        headers: { "Content-Type": img.headers.get("content-type") ?? "image/jpeg", "x-upsert": "true" },
        body,
      });
      if (!put.ok) throw new Error(`upload ${put.status}: ${(await put.text()).slice(0, 120)}`);
      uploaded++;
    } catch (err) {
      missing++;
      console.warn(`  photo skipped: ${src} (${err.message})`);
    }
  }
  console.log(`  photos ${Math.min(i + 50, paths.length)}/${paths.length} (new: ${uploaded}, missing: ${missing})`);
}
if (!publicBase) {
  const r = await api({ action: "blog_upload_urls", paths: [] });
  publicBase = r.publicBase;
}

// 2. Articles
let saved = 0;
for (let i = 0; i < posts.length; i += 10) {
  const batch = posts.slice(i, i + 10).map((p) => ({
    legacy_id: p.legacy_id,
    date: p.date,
    topic: p.topic,
    cover_path: p.cover,
    legacy_urls: p.translations.map((t) => t.legacy_url),
    translations: p.translations.map((t) => ({
      locale: t.locale,
      title: t.title.slice(0, 300),
      slug: t.slug.slice(0, 200),
      excerpt: t.excerpt ?? null,
      html: t.html.replaceAll("{{IMG}}/", publicBase),
    })),
  }));
  const r = await api({ action: "blog_upsert", posts: batch });
  saved += r.posts;
}
console.log(`Done: ${saved} articles in the PMS blog; ${uploaded} photos copied, ${missing} not found.`);
