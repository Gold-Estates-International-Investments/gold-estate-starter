import { createFileRoute } from "@tanstack/react-router";
import { openTeamInvite } from "@/lib/pms/users.server";

/** Link-preview bots (WhatsApp, Facebook, Slack, …) must not count as an opened invitation. */
const PREVIEW_BOT =
  /whatsapp|facebookexternalhit|facebot|slackbot|telegrambot|twitterbot|linkedinbot|discordbot|skypeuripreview|googlebot|bingbot|applebot/i;

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta property="og:title" content="${title}">
<meta property="og:description" content="Persoonlijke uitnodiging voor het PMS van Gold Estates | International Investments.">
<title>${title}</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f4ef;color:#1d1d1b;margin:0;display:grid;place-items:center;min-height:100vh}main{max-width:28rem;padding:2rem;background:#fff}h1{font-weight:300;font-size:1.6rem;margin:0 0 .75rem}p{line-height:1.5;margin:0}</style>
</head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

/**
 * /uitnodiging/<code> — the short invitation link from the Team table. Makes a fresh one-time
 * login link and redirects there; the person then chooses a password on /pms-admin/account.
 * Kept out of search engines: every answer is noindex, robots.txt disallows /uitnodiging/, and
 * the sitemap never lists it. The 10-character code is the only key; an unknown, expired or
 * replaced code answers 410 without saying which.
 */
export const Route = createFileRoute("/uitnodiging/$code")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (PREVIEW_BOT.test(request.headers.get("user-agent") ?? "")) {
          return page("Uitnodiging Gold Estates", "Open deze link om je account te activeren.");
        }
        try {
          const target = await openTeamInvite(params.code.toLowerCase());
          if (!target) {
            return page(
              "Deze link werkt niet meer",
              "De uitnodiging is verlopen of vervangen door een nieuwe. Vraag Bruno om een nieuwe link.",
              410,
            );
          }
          return new Response(null, {
            status: 302,
            headers: {
              location: target,
              "cache-control": "no-store",
              "referrer-policy": "no-referrer",
              "x-robots-tag": "noindex, nofollow",
            },
          });
        } catch (err) {
          console.error("[uitnodiging]", err instanceof Error ? err.message : err);
          return page("Er ging iets mis", "Probeer het over een paar minuten opnieuw.", 500);
        }
      },
    },
  },
});
