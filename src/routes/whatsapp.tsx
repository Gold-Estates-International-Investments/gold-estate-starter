// XMS Messenger — the project's own WhatsApp inbox. Copy to src/routes/whatsapp.tsx.
// Shows the hub's inbox for THIS project only (same screen as XMS Messenger, embedded).
//
// Access: the same password as the XMS Messenger login (checked by the hub, no extra Secret).
// Optional: the Secret XMS_INBOX_PASSWORD sets a separate team password for this site instead.
// If this app already has its own staff/admin login, use that check and drop the password form.
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * A separate team password for this site, if the Secret XMS_INBOX_PASSWORD is set.
 * Returns undefined when it is not set: then the hub checks the XMS Messenger password.
 */
function checkLocalPassword(password: string): string | null | undefined {
  const expected = process.env["XMS_INBOX_PASSWORD"]?.trim();
  if (!expected) return undefined;
  return safeEqual(password, expected) ? null : "Dat wachtwoord klopt niet.";
}

/** Ask the hub for a 12-hour link to this project's inbox. Server side: the key never leaves. */
const openXmsInbox = createServerFn({ method: "POST" })
  .validator((data: { password: string; name?: string }) => {
    if (typeof data?.password !== "string" || data.password.length > 200)
      throw new Error("Ongeldig");
    return data;
  })
  .handler(async ({ data }) => {
    const local = checkLocalPassword(data.password);
    if (local) return { ok: false as const, error: local };
    const hub = process.env["XMS_HUB_URL"]?.trim().replace(/\/+$/, "");
    const key = process.env["XMS_PROJECT_KEY"]?.trim();
    if (!hub || !key) {
      return { ok: false as const, error: "Dit project is nog niet gekoppeld. Open /xms-setup." };
    }
    const response = await fetch(`${hub}/api/v1/embed`, {
      method: "POST",
      headers: { "X-Project-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        viewer: data.name?.trim().slice(0, 80) || null,
        // No local password set: let XMS Messenger check its own login password.
        ...(local === undefined ? { password: data.password } : {}),
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
    if (body.error === "wrong_password") {
      return {
        ok: false as const,
        error: "Dat wachtwoord klopt niet. Gebruik je XMS Messenger-wachtwoord.",
      };
    }
    if (!response.ok || !body.url) {
      return {
        ok: false as const,
        error: "XMS Messenger gaf geen toegang. Controleer /xms-setup.",
      };
    }
    return { ok: true as const, url: body.url };
  });

export const Route = createFileRoute("/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp" }, { name: "robots", content: "noindex" }] }),
  component: WhatsAppInbox,
});

const STORAGE = "xms_inbox_url";

function WhatsAppInbox() {
  const open = useServerFn(openXmsInbox);
  const [url, setUrl] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Keep the link for this browser tab, so a reload does not ask for the password again.
  useEffect(() => {
    try {
      setUrl(sessionStorage.getItem(STORAGE));
      setName(localStorage.getItem("xms_inbox_name") ?? "");
    } catch {
      // Storage blocked: ask again.
    }
  }, []);

  if (url) {
    return (
      <iframe
        title="WhatsApp-inbox"
        src={url}
        className="fixed inset-0 h-dvh w-full border-0"
        allow="clipboard-write; web-share"
      />
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 px-4 font-sans">
      <form
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const r = await open({ data: { password, name } });
          setBusy(false);
          if (!r.ok) return setError(r.error);
          try {
            sessionStorage.setItem(STORAGE, r.url);
            localStorage.setItem("xms_inbox_name", name);
          } catch {
            // Fine: works for this view only.
          }
          setUrl(r.url);
        }}
      >
        <h1 className="text-lg font-semibold text-slate-900">WhatsApp-inbox</h1>
        <p className="mt-1 text-sm text-slate-600">
          De WhatsApp-gesprekken van dit project. Log in met je XMS Messenger-wachtwoord.
        </p>
        <label className="mt-5 block text-sm font-medium text-slate-800">
          Je naam
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Zo zien collega's wie antwoordde"
            className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
          />
        </label>
        <label className="mt-3 block text-sm font-medium text-slate-800">
          Wachtwoord
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
          />
        </label>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-5 h-10 w-full rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Openen…" : "Inbox openen"}
        </button>
      </form>
    </main>
  );
}
