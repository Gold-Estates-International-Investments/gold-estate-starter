// XMS Messenger — this project's own WhatsApp inbox (postbus install). Copy to src/routes/whatsapp.tsx.
// Shows the hub's inbox for THIS project only, in a full-page iframe. The site's server only asks
// the hub's database for a one-time link; the inbox itself asks for the XMS Messenger password.
// Works on every address, also *.vibepreview.app. No Secrets needed.
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { xms } from "@/server/xms-messenger";

const getInboxLink = createServerFn({ method: "POST" }).handler(async () => {
  try {
    return { ok: true as const, url: await xms.inboxLink() };
  } catch (error) {
    console.error("[xms] inbox link", error);
    return {
      ok: false as const,
      error:
        "De WhatsApp-inbox kon niet geopend worden. Is de site gekoppeld en goedgekeurd in XMS Messenger?",
    };
  }
});

export const Route = createFileRoute("/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp" }, { name: "robots", content: "noindex" }] }),
  component: WhatsAppInbox,
});

function WhatsAppInbox() {
  const open = useServerFn(getInboxLink);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void open().then((r) => (r.ok ? setUrl(r.url) : setError(r.error)));
  }, [open]);

  if (error)
    return (
      <main style={{ display: "grid", minHeight: "100dvh", placeItems: "center", padding: 24 }}>
        <p style={{ maxWidth: 420, textAlign: "center", fontSize: 14 }}>{error}</p>
      </main>
    );
  if (!url)
    return (
      <main style={{ display: "grid", minHeight: "100dvh", placeItems: "center" }}>
        <p style={{ fontSize: 14, opacity: 0.6 }}>WhatsApp-inbox laden…</p>
      </main>
    );
  return (
    <iframe
      src={url}
      title="WhatsApp-inbox"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        border: 0,
        zIndex: 2147483647,
        background: "#fff",
      }}
      allow="clipboard-write; microphone"
    />
  );
}
