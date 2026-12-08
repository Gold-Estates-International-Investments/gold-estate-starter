import { createFileRoute } from "@tanstack/react-router";
import { dictionaries, localeHome, type Locale } from "@/i18n";
import type { PropertyType } from "@/data/gold-estates";
import { regionCounts } from "@/lib/listings.server";
import { getPrefs, savePrefs, type Prefs } from "@/lib/weekly-mail.server";

/**
 * /api/mail/preferences?t=<token> — linked from every weekly mail and from the "welcome back"
 * mail. The visitor chooses email / WhatsApp and says what they look for; the weekly homes
 * combine this with their behaviour on the site (src/lib/weekly-mail.server.ts).
 */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TYPES: PropertyType[] = ["apartment", "penthouse", "villa"];

const shell = (code: Locale, title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="${code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} – Gold Estates</title>
<style>
body{margin:0;background:#f5f3ee;font-family:Arial,sans-serif;color:#0e0f11}
main{max-width:640px;margin:6vh auto;background:#fff;border-top:4px solid #b8a26c;padding:32px 28px}
h1{font-size:26px;font-weight:400;margin:24px 0 10px}
fieldset{border:0;border-top:1px solid #e8e2d6;margin:22px 0 0;padding:16px 0 0}
legend{font-weight:700;padding:0 0 8px}
label{display:flex;gap:10px;align-items:flex-start;margin:8px 0;line-height:1.4}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:0 16px}
.group{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b6b6b;margin:12px 0 2px}
input[type=number],select{font:inherit;padding:10px;border:1px solid #d9d3c7;width:100%;max-width:260px;box-sizing:border-box}
input[type=checkbox],input[type=radio]{margin-top:3px;accent-color:#8a6d2f}
button{margin-top:26px;font:inherit;font-weight:700;background:#0e0f11;color:#fff;border:0;padding:13px 26px;cursor:pointer}
a{color:#8a6d2f}
</style></head>
<body><script>(function(){try{var k=new URLSearchParams(location.search).get("gm");if(k)navigator.sendBeacon("/api/mail/event",new Blob([JSON.stringify({m:k,path:"/preferences"})],{type:"application/json"}))}catch(e){}})()</script><main><div style="font-size:20px;letter-spacing:.04em"><strong style="color:#b8a26c">GOLD</strong>ESTATES</div>${body}</main></body></html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    },
  );

const localeOf = (l: string | null | undefined) => (l && l in dictionaries ? l : "en") as Locale;

/**
 * Without a valid link we do not know the reader's language: take the best match from the
 * browser (Accept-Language), e.g. "nl-BE,nl;q=0.9" → nl-be, "fr-FR" → fr, else English.
 */
const browserLocale = (request: Request): Locale => {
  const header = request.headers.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]!.trim().toLowerCase();
    if (!tag) continue;
    if (tag in dictionaries) return tag as Locale;
    const base = tag.split("-")[0]!;
    if (base in dictionaries) return base as Locale;
  }
  return "en";
};

const invalid = (code: Locale) => {
  const m = dictionaries[code].mail;
  return shell(
    code,
    m.prefsTitle,
    `<h1>${esc(m.prefsTitle)}</h1><p>${esc(m.prefsInvalid)}</p><p><a href="${localeHome(code)}">${esc(m.backHome)} →</a></p>`,
  );
};

export const Route = createFileRoute("/api/mail/preferences")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("t") ?? "";
        const view = await getPrefs(token);
        if (!view) return invalid(browserLocale(request));
        const code = localeOf(view.locale);
        const t = dictionaries[code];
        const m = t.mail;
        // An empty form starts from what their behaviour says.
        const p: Prefs = Object.keys(view.prefs).length ? view.prefs : view.guess;
        const regions = await regionCounts();
        const check = (on: boolean | undefined) => (on ? " checked" : "");
        const regionBox = (c: "es" | "ae") =>
          Object.entries(regions[c] ?? {})
            .filter(([, n]) => n > 0)
            .sort((a, b) => b[1] - a[1])
            .map(
              ([r]) =>
                `<label><input type="checkbox" name="region" value="${esc(r)}"${check(p.regions?.includes(r))}> ${esc(r)}</label>`,
            )
            .join("");
        const beds = [1, 2, 3, 4, 5]
          .map((n) => `<option value="${n}"${p.beds === n ? " selected" : ""}>${n}+</option>`)
          .join("");
        const body = `<h1>${esc(m.prefsTitle)}</h1><p style="line-height:1.55">${esc(m.prefsIntro)}</p>
<form method="post">
<fieldset><legend>${esc(m.prefsChannels)}</legend>
<label><input type="checkbox" name="email" value="1"${check(view.email)}> ${esc(m.prefsEmail)}</label>
<label><input type="checkbox" name="whatsapp" value="1"${check(view.whatsapp)}> ${esc(m.prefsWhatsapp)}</label></fieldset>
<fieldset><legend>${esc(m.prefsCountry)}</legend>
<label><input type="radio" name="country" value=""${check(!p.country)}> ${esc(m.prefsBoth)}</label>
<label><input type="radio" name="country" value="es"${check(p.country === "es")}> ${esc(m.prefsSpain)}</label>
<label><input type="radio" name="country" value="ae"${check(p.country === "ae")}> ${esc(m.prefsDubai)}</label></fieldset>
<fieldset><legend>${esc(m.prefsRegions)}</legend>
<div class="group">${esc(m.prefsSpain)}</div><div class="grid">${regionBox("es")}</div>
<div class="group">${esc(m.prefsDubai)}</div><div class="grid">${regionBox("ae")}</div></fieldset>
<fieldset><legend>${esc(m.prefsTypes)}</legend><div class="grid">${TYPES.map(
          (ty) =>
            `<label><input type="checkbox" name="type" value="${ty}"${check(p.types?.includes(ty))}> ${esc(t.search.types[ty])}</label>`,
        ).join("")}</div></fieldset>
<fieldset><legend>${esc(m.prefsBudget)}</legend>
<input type="number" name="max" min="50000" step="10000" inputmode="numeric" value="${p.max ?? ""}" placeholder="${esc(m.prefsAny)}"></fieldset>
<fieldset><legend>${esc(m.prefsBeds)}</legend>
<select name="beds"><option value="">${esc(m.prefsAny)}</option>${beds}</select></fieldset>
<button type="submit">${esc(m.prefsSave)}</button>
</form>`;
        return shell(code, m.prefsTitle, body);
      },
      POST: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("t") ?? "";
        const f = await request.formData();
        const num = (k: string, lo: number, hi: number) => {
          const n = Number(f.get(k));
          return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : undefined;
        };
        const country = f.get("country");
        const regions = f
          .getAll("region")
          .map(String)
          .filter((r) => r.length <= 80)
          .slice(0, 40);
        const types = f
          .getAll("type")
          .map(String)
          .filter((x): x is PropertyType => (TYPES as string[]).includes(x));
        const max = num("max", 10_000, 100_000_000);
        const beds = num("beds", 1, 10);
        const prefs: Prefs = {
          ...(country === "es" || country === "ae" ? { country } : {}),
          ...(regions.length ? { regions } : {}),
          ...(types.length ? { types } : {}),
          ...(max ? { max } : {}),
          ...(beds ? { beds } : {}),
        };
        const locale = await savePrefs(token, {
          email: f.get("email") === "1",
          whatsapp: f.get("whatsapp") === "1",
          prefs,
        });
        if (!locale) return invalid(browserLocale(request));
        const code = localeOf(locale);
        const m = dictionaries[code].mail;
        return shell(
          code,
          m.prefsSaved,
          `<h1>${esc(m.prefsSaved)}</h1><p style="line-height:1.55">${esc(m.prefsSavedText)}</p><p><a href="?t=${esc(token)}">${esc(m.prefsTitle)}</a> · <a href="${localeHome(code)}">${esc(m.backHome)} →</a></p>`,
        );
      },
    },
  },
});
