import { createFileRoute } from "@tanstack/react-router";
import { dictionaries, localeHome, type Locale } from "@/i18n";
import { unsubscribe } from "@/lib/weekly-mail.server";

/**
 * /api/mail/unsubscribe?t=<token> — the link at the bottom of every weekly mail (GET shows a
 * page), and the one-click unsubscribe of Gmail / Outlook (POST, List-Unsubscribe-Post).
 */
const page = (locale: string | null) => {
  const code = (locale && locale in dictionaries ? locale : "en") as Locale;
  const m = dictionaries[code].mail;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return new Response(
    `<!doctype html><html lang="${code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(m.unsubscribedTitle)} – Gold Estates</title></head>
<body style="margin:0;background:#f5f3ee;font-family:Arial,sans-serif;color:#0e0f11">
<main style="max-width:560px;margin:12vh auto;background:#fff;border-top:4px solid #b8a26c;padding:32px 28px">
<div style="font-size:20px;letter-spacing:.04em"><strong style="color:#b8a26c">GOLD</strong>ESTATES</div>
<h1 style="font-size:26px;font-weight:400;margin:24px 0 12px">${esc(m.unsubscribedTitle)}</h1>
<p style="line-height:1.6">${esc(m.unsubscribedText)}</p>
<p><a href="${localeHome(code)}" style="color:#8a6d2f">${esc(m.backHome)} →</a></p></main></body></html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    },
  );
};

export const Route = createFileRoute("/api/mail/unsubscribe")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("t") ?? "";
        return page(await unsubscribe(token, "link"));
      },
      POST: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("t") ?? "";
        await unsubscribe(token, "one-click");
        return new Response("OK", { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
