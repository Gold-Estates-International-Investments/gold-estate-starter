import { useEffect, useState } from "react";
import {
  checkFollowupTest,
  followupSellers,
  sendFollowupTest,
  type FollowupSeller,
} from "@/lib/pms/followup-send.functions";

type Sent = { to: string; from: string; threadId: string; note: string | null };

/**
 * Test step for follow-up mails: sends the mail shown above from the chosen seller's own Gmail,
 * only to the logged-in admin, and can put a note on a GOAT test contact.
 */
export function FollowupTestSend({
  subject,
  html,
  label,
  adviserName,
}: {
  subject: string;
  html: string;
  label: string;
  adviserName: string;
}) {
  const [sellers, setSellers] = useState<FollowupSeller[] | null>(null);
  const [seller, setSeller] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<(Sent & { seller: string }) | null>(null);
  const [check, setCheck] = useState<string | null>(null);

  useEffect(() => {
    followupSellers()
      .then((list) => {
        setSellers(list);
        const first = adviserName.split(" ")[0]?.toLowerCase() ?? "";
        setSeller(
          (list.find((s) => s.name.toLowerCase().startsWith(first)) ?? list[0])?.email ?? "",
        );
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [adviserName]);

  const person = sellers?.find((s) => s.email === seller);
  const sel = "h-10 rounded-md border bg-background px-2 text-sm";

  async function send() {
    if (!person) return;
    setBusy(true);
    setError(null);
    setSent(null);
    setCheck(null);
    try {
      const r = await sendFollowupTest({
        data: {
          seller: person.email,
          sellerName: person.name,
          subject,
          html,
          label,
          notePhone: phone || undefined,
        },
      });
      setSent({ ...r, seller: person.email });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function checkReply() {
    if (!sent) return;
    setBusy(true);
    try {
      const r = await checkFollowupTest({ data: { seller: sent.seller, threadId: sent.threadId } });
      setCheck(
        r.bounced
          ? "⚠️ Niet afgeleverd."
          : r.replied
            ? `💬 Antwoord ontvangen: "${r.snippet ?? ""}"`
            : "Nog geen antwoord in deze mailwissel.",
      );
    } catch (e) {
      setCheck(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <div className="font-medium">Test: verstuur deze mail naar jezelf</div>
      <p className="text-muted-foreground">
        Gaat alleen naar jouw PMS-adres, vanuit de eigen Gmail van de gekozen verkoper. Nooit naar
        een lead.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          Verzenden als (verkoper in GOAT)
          <select className={sel} value={seller} onChange={(e) => setSeller(e.target.value)}>
            {!sellers && <option>Laden…</option>}
            {sellers?.map((s) => (
              <option key={s.email} value={s.email}>
                {s.name} · {s.email}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Telefoon van een TESTcontact in GOAT (optioneel, voor de notitie)
          <input
            className={sel}
            value={phone}
            inputMode="tel"
            placeholder="+32…"
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="h-10 rounded-md bg-foreground px-4 text-background disabled:opacity-50"
          disabled={busy || !person}
          onClick={send}
        >
          {busy ? "Bezig…" : "Stuur testmail naar mij"}
        </button>
        {sent && (
          <button className="h-10 rounded-md border px-4" disabled={busy} onClick={checkReply}>
            Antwoord nakijken
          </button>
        )}
      </div>
      {error && <p className="text-[#b3261e]">{error}</p>}
      {sent && (
        <div className="space-y-1">
          <p>
            ✅ Verzonden naar {sent.to}, afzender <strong>{sent.from}</strong>.
          </p>
          {sent.note &&
            (sent.note === "ok" ? (
              <p>📝 Notitie gezet op het GOAT-testcontact.</p>
            ) : (
              <p className="text-[#b3261e]">GOAT-notitie mislukt: {sent.note}</p>
            ))}
        </div>
      )}
      {check && <p>{check}</p>}
    </div>
  );
}
