// XMS Messenger setup wizard — copy to src/routes/xms-setup.tsx in a TanStack Start project.
// Open https://<this site>/xms-setup and follow the steps: connect, put the key in Secrets, check.
// The key is shown once in this browser only; it is never stored in this app or in code.
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

/** The XMS Messenger hub. Filled in by the hub when the skill is installed from /api/skill. */
const HUB = "https://xms-messenger.vibepreview.app";

type Status =
  | { state: "missing"; hubSet: boolean; keySet: boolean; reach: string | null }
  | { state: "invalid"; error: string }
  | { state: "connected"; project: string };

/** Are XMS_HUB_URL and XMS_PROJECT_KEY in Secrets, and does the hub accept the key? */
const getXmsStatus = createServerFn({ method: "GET" }).handler(async (): Promise<Status> => {
  const hub = process.env["XMS_HUB_URL"]?.trim().replace(/\/+$/, "");
  const key = process.env["XMS_PROJECT_KEY"]?.trim();
  if (!hub || !key) {
    // Not connected yet: at least check that this site can reach XMS Messenger at all.
    let reach: string | null = null;
    try {
      const ping = await fetch(`${HUB}/api/health`);
      const text = await ping.text();
      if (!ping.ok || !text.includes("xms-messenger")) {
        reach = `antwoord ${ping.status}: ${text
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 160)}`;
      }
    } catch (error) {
      reach = error instanceof Error ? error.message : "netwerkfout";
    }
    return { state: "missing", hubSet: Boolean(hub), keySet: Boolean(key), reach };
  }
  try {
    const response = await fetch(`${hub}/api/v1/project`, { headers: { "X-Project-Key": key } });
    if (!response.ok) {
      return {
        state: "invalid",
        error:
          response.status === 401
            ? "De sleutel in XMS_PROJECT_KEY wordt niet aanvaard. Maak een nieuwe en vervang hem."
            : `XMS Messenger antwoordde met ${response.status}. Controleer XMS_HUB_URL.`,
      };
    }
    const data = (await response.json()) as { project?: { name?: string } };
    return { state: "connected", project: data.project?.name ?? "je project" };
  } catch {
    return {
      state: "invalid",
      error: "XMS Messenger is niet bereikbaar op het adres in XMS_HUB_URL.",
    };
  }
});

/** Redeem the one-time code from XMS Messenger for the new key (server side). */
const redeemXmsCode = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => {
    if (typeof data?.code !== "string" || data.code.length > 4000)
      throw new Error("Ongeldige code");
    return data;
  })
  .handler(async ({ data }) => {
    let response: Response;
    try {
      response = await fetch(`${HUB}/api/v1/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: data.code }),
      });
    } catch (error) {
      return {
        ok: false as const,
        error: `XMS Messenger is niet bereikbaar vanaf deze site (${error instanceof Error ? error.message : "netwerkfout"}).`,
      };
    }
    const text = await response.text();
    let body: { apiKey?: string; hubUrl?: string; project?: { name: string }; error?: string } = {};
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      // Not JSON: show what came back, so the cause is visible.
    }
    if (!response.ok || !body.apiKey) {
      return {
        ok: false as const,
        error:
          body.error ??
          `Koppelen mislukt: XMS Messenger antwoordde met ${response.status}. ${text
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 200)}`,
      };
    }
    return {
      ok: true as const,
      apiKey: body.apiKey,
      hubUrl: body.hubUrl ?? HUB,
      project: body.project?.name ?? "",
    };
  });

export const Route = createFileRoute("/xms-setup")({
  head: () => ({
    meta: [{ title: "XMS Messenger koppelen" }, { name: "robots", content: "noindex" }],
  }),
  component: XmsSetup,
});

function CopyIcon({ done }: { done: boolean }) {
  return done ? (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
    </svg>
  );
}

/** A text with a copy icon next to it. */
function CopyField({
  label,
  value,
  mono = true,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="mt-1 flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 py-1 pr-1 pl-2.5">
        <code
          className={`min-w-0 flex-1 truncate text-[13px] text-slate-900 ${mono ? "font-mono" : ""}`}
          title={value}
        >
          {value}
        </code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className={`grid size-8 shrink-0 place-items-center rounded-md ${
            copied
              ? "bg-green-600 text-white"
              : "text-slate-600 hover:bg-slate-200 hover:text-slate-900"
          }`}
          aria-label={copied ? `${label} gekopieerd` : `${label} kopiëren`}
          title={copied ? "Gekopieerd" : "Kopiëren"}
        >
          <CopyIcon done={copied} />
        </button>
      </div>
    </div>
  );
}

/** One secret: its name and its value side by side, each with a copy icon. */
function Copy({ name, value }: { name: string; value: string }) {
  return (
    <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <CopyField label="Name" value={name} />
      <CopyField label="Value" value={value} />
    </div>
  );
}

function Step({
  n,
  title,
  done,
  active,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={`rounded-xl border bg-white p-5 ${active ? "border-blue-600 shadow-sm" : "border-slate-200"}`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
            done
              ? "bg-green-600 text-white"
              : active
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-500"
          }`}
        >
          {done ? "✓" : n}
        </span>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      </div>
      {active ? <div className="mt-4 space-y-3 text-sm text-slate-700">{children}</div> : null}
    </li>
  );
}

function XmsSetup() {
  const fetchStatus = useServerFn(getXmsStatus);
  const redeem = useServerFn(redeemXmsCode);
  const [status, setStatus] = useState<Status | null>(null);
  const [key, setKey] = useState<{ apiKey: string; hubUrl: string; project: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  // In an editor preview (an iframe) the trip to XMS Messenger and back does not work reliably.
  const [framed, setFramed] = useState(false);
  const [siteOpen, setSiteOpen] = useState(false);
  // The AI Studio project link, remembered in this browser, to open its Secrets beside the wizard.
  const [studioUrl, setStudioUrl] = useState("");
  const [studioInput, setStudioInput] = useState("");
  const saveStudioUrl = (value: string) => {
    const match = /^(https:\/\/[^?#]+\/vibe\/projects\/\d+)/.exec(value.trim());
    const clean = match?.[1] ?? "";
    setStudioUrl(clean);
    setStudioInput("");
    try {
      if (clean) localStorage.setItem("xms_studio_url", clean);
      else localStorage.removeItem("xms_studio_url");
    } catch {
      // Not remembered; fine for this visit.
    }
  };
  const openSecrets = () => {
    const width = Math.min(1100, Math.round(window.screen.availWidth * 0.55));
    window.open(
      `${studioUrl}?view=more&more=secrets`,
      "xms_secrets",
      `width=${width},height=${window.screen.availHeight},left=${window.screen.availWidth - width},top=0`,
    );
  };

  const check = async () => {
    setChecking(true);
    setStatus(await fetchStatus());
    setChecking(false);
  };

  useEffect(() => {
    try {
      setStudioUrl(localStorage.getItem("xms_studio_url") ?? "");
    } catch {
      // Ignore.
    }
    try {
      setFramed(window.self !== window.top);
    } catch {
      setFramed(true);
    }
    const url = new URL(window.location.href);
    const code = url.searchParams.get("xms_code");
    if (code) {
      // Remove the code from the address bar right away; it is single-purpose.
      url.searchParams.delete("xms_code");
      window.history.replaceState(null, "", url.toString());
      void redeem({ data: { code } })
        .then((r) => (r.ok ? setKey(r) : setError(r.error)))
        .catch((e: unknown) =>
          setError(`Koppelen mislukt: ${e instanceof Error ? e.message : String(e)}`),
        );
    }
    void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connected = status?.state === "connected";
  const step = connected ? 4 : key ? 2 : 1;
  // Built on click: the site's own address is only known in the browser.
  const connect = () => {
    window.location.href = `${HUB}/connect?return=${encodeURIComponent(
      `${window.location.origin}/xms-setup`,
    )}`;
  };

  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10 font-sans">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-medium text-blue-700">XMS Messenger</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          WhatsApp koppelen aan deze website
        </h1>
        <p className="mt-2 text-slate-600">
          Daarna komt elke nieuwe lead van deze site in XMS Messenger, en krijgt je team meteen een
          WhatsApp-melding.
        </p>

        {framed ? (
          <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
            <p className="font-medium">Open deze pagina in een eigen tabblad.</p>
            <p className="mt-1 text-sm">
              In een voorbeeldvenster (zoals de preview van AI Studio) werkt het koppelen niet.
              Gebruik het echte adres van je site.
            </p>
            <a
              href={typeof window === "undefined" ? "/xms-setup" : window.location.href}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex h-9 items-center rounded-md bg-amber-600 px-3 text-sm font-medium text-white hover:bg-amber-700"
            >
              Open in een nieuw tabblad
            </a>
          </div>
        ) : null}
        {status?.state === "missing" ? (
          <p className={`mt-4 text-sm ${status.reach ? "text-red-700" : "text-green-700"}`}>
            {status.reach
              ? `XMS Messenger is niet bereikbaar vanaf deze site (${status.reach}).`
              : "✓ XMS Messenger is bereikbaar vanaf deze site."}
          </p>
        ) : null}
        {connected ? (
          <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-green-900">
            Gekoppeld aan <strong>{status.project}</strong>. Alles is klaar.
          </div>
        ) : null}
        {error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
            {error}
          </div>
        ) : null}

        <ol className="mt-6 space-y-3">
          <Step n={1} title="Verbinden met XMS Messenger" done={step > 1} active={step === 1}>
            <p>
              Klik op de knop. Je gaat naar XMS Messenger (log in als dat gevraagd wordt), kiest het
              project en klikt <strong>Sleutel maken</strong>. Je komt daarna automatisch hier
              terug.
            </p>
            <button
              type="button"
              onClick={connect}
              className="inline-flex h-10 items-center rounded-md bg-blue-600 px-4 font-medium text-white hover:bg-blue-700"
            >
              Verbinden met XMS Messenger
            </button>
          </Step>

          <Step n={2} title="Sleutel in Secrets zetten" done={step > 2} active={step === 2}>
            {key ? (
              <>
                <p>
                  Je nieuwe sleutel voor <strong>{key.project}</strong>. Hij wordt maar één keer
                  getoond: zet hem nu in Secrets.
                </p>
                <Copy name="XMS_HUB_URL" value={key.hubUrl} />
                <Copy name="XMS_PROJECT_KEY" value={key.apiKey} />
                <div className="rounded-lg bg-slate-100 p-4">
                  <p className="font-medium text-slate-900">Zo zet je ze in Secrets (AI Studio):</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>
                      Open dit project in AI Studio.{" "}
                      {studioUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={openSecrets}
                            className="font-medium text-blue-700 underline underline-offset-2"
                          >
                            Open Secrets naast deze pagina
                          </button>{" "}
                          <button
                            type="button"
                            onClick={() => saveStudioUrl("")}
                            className="text-xs text-slate-500 underline"
                          >
                            andere link
                          </button>
                        </>
                      ) : (
                        <span className="mt-1.5 flex gap-2">
                          <input
                            value={studioInput}
                            onChange={(e) => setStudioInput(e.target.value)}
                            placeholder="Plak hier één keer de link van je AI Studio-project"
                            className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => saveStudioUrl(studioInput)}
                            disabled={!/\/vibe\/projects\/\d+/.test(studioInput)}
                            className="h-9 shrink-0 rounded-md bg-slate-900 px-3 text-sm font-medium text-white disabled:opacity-40"
                          >
                            Bewaar
                          </button>
                        </span>
                      )}
                    </li>
                    <li>
                      Klik bovenaan op <strong>More</strong>, dan links op <strong>Cloud</strong> →{" "}
                      <strong>Secrets</strong>.
                    </li>
                    <li>
                      Klik <strong>Add secret</strong>. Kopieer hierboven bij{" "}
                      <code>XMS_HUB_URL</code> de Name en de Value (de icoontjes) en plak ze.
                      Opslaan.
                    </li>
                    <li>
                      Nog eens <strong>Add secret</strong>, nu met de Name en Value van{" "}
                      <code>XMS_PROJECT_KEY</code>. Opslaan. Bestaat hij al? Kies dan bij die secret{" "}
                      <strong>…</strong> → vervangen.
                    </li>
                    <li>Kom terug naar deze pagina en klik op Controleren.</li>
                  </ol>
                  <p className="mt-2 text-xs text-slate-500">
                    Ander platform (Vercel, Netlify, Cloudflare)? Zet dezelfde twee namen en waarden
                    bij de Environment Variables van het project.
                  </p>
                </div>
              </>
            ) : null}
            <button
              type="button"
              onClick={check}
              disabled={checking}
              className="inline-flex h-10 items-center rounded-md bg-blue-600 px-4 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {checking ? "Controleren…" : "Controleren"}
            </button>
            {status?.state === "missing" && !checking ? (
              <p className="text-amber-700">
                Nog niet gevonden:{" "}
                {[!status.hubSet && "XMS_HUB_URL", !status.keySet && "XMS_PROJECT_KEY"]
                  .filter(Boolean)
                  .join(" en ")}
                . Net opgeslagen? Wacht enkele seconden en klik opnieuw.
              </p>
            ) : null}
            {status?.state === "invalid" && !checking ? (
              <p className="text-red-700">{status.error}</p>
            ) : null}
          </Step>

          <Step n={3} title="Testen" done={false} active={step === 4}>
            <p>
              Vul het contactformulier van deze site in met je eigen naam en gsm-nummer. Binnen
              enkele seconden krijgt het team de WhatsApp-melding en staat de lead in de XMS
              Messenger-inbox.
            </p>
            <button
              type="button"
              onClick={() => setSiteOpen(true)}
              className="inline-flex h-10 items-center rounded-md bg-blue-600 px-4 font-medium text-white hover:bg-blue-700"
            >
              Open het formulier hier
            </button>
            <p className="text-slate-500">
              Geen melding? Kijk in XMS Messenger bij het project of er een template gekozen is bij
              "Melding bij nieuwe lead" en of je bij de medewerkers staat.
            </p>
          </Step>
        </ol>
      </div>
      {siteOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Formulier van deze site"
          className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 p-2 sm:p-6"
          onClick={() => setSiteOpen(false)}
        >
          <div
            className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
              <p className="text-sm text-slate-700">
                Vul het formulier in met je eigen naam en gsm-nummer. Sluit daarna dit venster.
              </p>
              <button
                type="button"
                onClick={() => setSiteOpen(false)}
                className="h-9 shrink-0 rounded-md bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-700"
              >
                Sluiten
              </button>
            </div>
            <iframe title="Deze site" src="/" className="min-h-0 flex-1 border-0" />
          </div>
        </div>
      ) : null}
    </main>
  );
}
