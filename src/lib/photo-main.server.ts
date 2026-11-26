/**
 * Ready-made main photos (db/pms/053_photo_main.sql): an 800 px WebP per home in the public
 * bucket "photo-main". The site swaps a home's main photo for the ready-made file when there
 * is one (mainPhoto), so cards and the top of a property page load at once, without the
 * resize service. The nightly GitHub Action makes the missing ones (todo → save).
 * The original address rides along as ?o=… so a larger size or a fallback stays possible.
 */
import { memo } from "./memo.server";

function cfg() {
  return {
    url:
      process.env["SUPABASE_URL"] ??
      (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
      "",
    key:
      process.env["SUPABASE_PUBLISHABLE_KEY"] ??
      (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
      "",
  };
}

let full: Map<string, string> | null = null;

/**
 * The ready-made files for just these photos: from the full list when this server has it
 * already, else one small question for these addresses (no waiting for ~4,000 rows on the
 * first visit); the full list is loaded meanwhile for the next visitors.
 */
export async function mainPhotosFor(srcs: string[]): Promise<Map<string, string>> {
  if (full) {
    void mainPhotos(); // refreshes in the background when older than 10 minutes
    return full;
  }
  const loading = mainPhotos();
  const want = [...new Set(srcs.filter(Boolean))];
  if (!want.length) return new Map();
  try {
    const { url, key } = cfg();
    const list = want.map((s) => `"${s.replace(/["\\]/g, "")}"`).join(",");
    const res = await fetch(
      `${url}/rest/v1/photo_main?select=src,file&src=in.(${encodeURIComponent(list)})`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return await loading;
    const rows = (await res.json()) as Array<{ src: string; file: string }>;
    return new Map(rows.map((r) => [r.src, r.file]));
  } catch {
    return new Map();
  }
}

/** Original address → ready-made file path (memory cache 10 minutes; empty before 053). */
export function mainPhotos(): Promise<Map<string, string>> {
  return memo("photoMain", 10 * 60_000, async () => {
    const { url, key } = cfg();
    const out = new Map<string, string>();
    try {
      for (let from = 0; from < 100_000; from += 1000) {
        const res = await fetch(`${url}/rest/v1/photo_main?select=src,file&order=src`, {
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            Range: `${from}-${from + 999}`,
          },
        });
        if (!res.ok) break;
        const rows = (await res.json()) as Array<{ src: string; file: string }>;
        for (const r of rows) out.set(r.src, r.file);
        if (rows.length < 1000) break;
      }
    } catch {
      // Before db/pms/053: no ready-made photos.
    }
    if (out.size) full = out;
    return out;
  });
}

/** The ready-made file for an original photo address, or the original itself. */
export function mainPhoto(map: Map<string, string>, src: string): string {
  const file = src ? map.get(src) : undefined;
  if (!file) return src;
  return `${cfg().url}/storage/v1/object/public/photo-main/${file}?o=${encodeURIComponent(src)}`;
}

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const srcOf = (r: { storage_path: string | null; source_url: string | null }) =>
  r.storage_path
    ? `${cfg().url}/storage/v1/object/public/property-images/${r.storage_path}`
    : (r.source_url ?? "");

/** Main photos that have no ready-made file yet (for the GitHub Action). */
export async function photoMainTodo(limit = 200) {
  const client = await db();
  const srcs = await client.rpc("photo_main_sources");
  if (srcs.error) throw new Error(srcs.error.message);
  const done = await mainPhotosFresh();
  const todo: string[] = [];
  for (const r of (srcs.data ?? []) as Array<{
    storage_path: string | null;
    source_url: string | null;
  }>) {
    const src = srcOf(r);
    if (src && /^https?:\/\//.test(src) && !done.has(src)) todo.push(src);
  }
  return {
    total: (srcs.data ?? []).length,
    missing: todo.length,
    todo: [...new Set(todo)].slice(0, limit),
  };
}

async function mainPhotosFresh(): Promise<Set<string>> {
  const client = await db();
  const out = new Set<string>();
  for (let from = 0; from < 100_000; from += 1000) {
    const r = await client
      .from("photo_main")
      .select("src")
      .range(from, from + 999);
    for (const x of (r.data ?? []) as Array<{ src: string }>) out.add(x.src);
    if ((r.data ?? []).length < 1000) break;
  }
  return out;
}

/** Stores one ready-made photo (WebP, base64) made by the GitHub Action. */
export async function photoMainSave(src: string, webpBase64: string) {
  const bytes = Uint8Array.from(atob(webpBase64), (c) => c.charCodeAt(0));
  if (bytes.length > 1_000_000) throw new Error("too large");
  if (String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") throw new Error("not a WebP");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(src)));
  const file = `${[...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("")}.webp`;
  const client = await db();
  const up = await client.storage.from("photo-main").upload(file, bytes, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: true,
  });
  if (up.error) throw new Error(up.error.message);
  const ins = await client
    .from("photo_main")
    .upsert({ src, file, bytes: bytes.length, created_at: new Date().toISOString() });
  if (ins.error) throw new Error(ins.error.message);
  return { file, bytes: bytes.length };
}
