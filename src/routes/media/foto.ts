import { createFileRoute } from "@tanstack/react-router";

/**
 * GET /media/foto?u=<photo url>: a listing photo from the photo hosts of our own stock, served
 * from our domain. The PMS campaign video draws photos on a canvas and exports it as a video;
 * a browser only allows that for photos from the same origin. Only the listed hosts are served.
 */
const HOSTS = new Set(["es-metainmo.ams3.cdn.digitaloceanspaces.com", "fotos15.apinmo.com"]);
const MAX = 15 * 1024 * 1024;

export const Route = createFileRoute("/media/foto")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const raw = new URL(request.url).searchParams.get("u") ?? "";
        let src: URL;
        try {
          src = new URL(raw);
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        if (src.protocol !== "https:" || !HOSTS.has(src.hostname)) {
          return new Response("Not found", { status: 404 });
        }
        const res = await fetch(src, { redirect: "error" }).catch(() => null);
        const type = res?.headers.get("content-type") ?? "";
        const size = Number(res?.headers.get("content-length") ?? 0);
        if (!res?.ok || !type.startsWith("image/") || size > MAX) {
          return new Response("Not found", { status: 404 });
        }
        return new Response(res.body, {
          headers: {
            "content-type": type,
            "cache-control": "public, max-age=86400, s-maxage=604800",
            "x-robots-tag": "noindex",
          },
        });
      },
    },
  },
});
