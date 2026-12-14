import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { createTeamInviteLink, getTeamInviteStatus } from "@/lib/pms/users.functions";
import { MailGuide } from "@/components/pms/mail-guide";
import {
  BOARD_LABELS,
  signatureEmail,
  signatureHtml,
  signatureText,
  type SignatureBoard,
} from "@/lib/email-signature";

/**
 * E-mail signatures: every team member fills in their own job title and phone number, sees
 * the signature and copies it into Gmail or Apple Mail. Also open to logged-in team members
 * without a PMS role (see route.tsx); the database decides what each person may read and
 * change (db/pms/100_email_signatures.sql).
 */
export const Route = createFileRoute("/pms-admin/email-signatures")({
  head: () => ({ meta: [{ title: "E-mail instellen — Gold Estates" }] }),
  component: SignaturesPage,
});

interface SignatureRow {
  id: string;
  local_part: string;
  full_name: string;
  job_title: string | null;
  phone: string | null;
  board: SignatureBoard;
  sort: number;
  active: boolean;
  updated_at: string;
}

const OWN_DOMAINS = ["gold-estates.be", "gold-estates.com"];
/** Only Bruno De Troch sees (and can pick) the five-country board. */
const WORLD_BOARD_OWNER = "bruno";

function ownLocalPart(email: string | undefined): string | null {
  const [local, domain] = (email ?? "").toLowerCase().split("@");
  return local && domain && OWN_DOMAINS.includes(domain) ? local : null;
}

function SignaturesPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const mine = ownLocalPart(auth.session?.user.email);
  const [selected, setSelected] = useState<string | null>(null);
  // Admins can look at the page the way a team member without rights sees it.
  const [preview, setPreview] = useState(false);
  const manage = auth.can("signatures") && !preview;

  const rows = useQuery({
    queryKey: ["pms", "email-signatures"],
    queryFn: async () => {
      const res = await db.from("email_signatures").select("*").order("sort").order("full_name");
      if (res.error) throw res.error;
      return (res.data ?? []) as SignatureRow[];
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["pms", "email-signatures"] });

  const create = useMutation({
    mutationFn: async () => {
      if (!mine) throw new Error("Log in met je adres van Gold Estates.");
      const res = await db
        .from("email_signatures")
        .insert({ local_part: mine, full_name: auth.profile?.full_name || mine });
      if (res.error) throw res.error;
    },
    onSuccess: refresh,
  });

  const list = rows.data ?? [];
  const own = list.find((r) => r.local_part === mine) ?? null;
  const current = (selected && list.find((r) => r.id === selected)) || own;

  return (
    <div className="wrap py-8 md:py-12">
      <h1 className="text-4xl font-light tracking-[-0.03em] md:text-5xl">E-mail instellen</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
        In vier stappen mail je vanaf je .com-adres met de handtekening van Gold Estates. Kies je
        mailprogramma, dan zie je alleen de stappen die voor jou gelden.
      </p>

      {auth.can("signatures") && (
        <div
          className={`mt-5 flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm ${preview ? "bg-[#fff4d6]" : "bg-white"}`}
        >
          <span className="flex-1">
            {preview
              ? `Voorbeeld: zo ziet ${current ? firstName(current.full_name) : "een teamlid"} deze pagina. De Team-tabel en de beheervelden zijn verborgen.`
              : "Wil je zien wat een teamlid zonder beheerrechten te zien krijgt?"}
          </span>
          <Button size="sm" variant="outline" onClick={() => setPreview((v) => !v)}>
            {preview ? "Terug naar beheer" : "Bekijk als teamlid"}
          </Button>
        </div>
      )}

      {rows.error && <MissingTable error={rows.error} />}

      {!rows.isLoading && !rows.error && !current && (
        <div className="mt-6 max-w-xl bg-white p-5 text-sm">
          {mine ? (
            <>
              <p>Er is nog geen handtekening voor {signatureEmail(mine)}.</p>
              <Button className="mt-4" onClick={() => create.mutate()} disabled={create.isPending}>
                {create.isPending ? "Bezig…" : "Maak mijn handtekening"}
              </Button>
              {create.error && <ErrorLine error={create.error} />}
            </>
          ) : (
            <p>
              Je bent ingelogd als {auth.session?.user.email}. Een handtekening hoort bij een adres
              op gold-estates.be of gold-estates.com.
            </p>
          )}
        </div>
      )}

      {current && (
        <MailGuide
          who={current.local_part}
          email={signatureEmail(current.local_part)}
          signatureReady={Boolean(current.job_title && current.phone)}
          onCopySignature={() => {
            const saved = {
              localPart: current.local_part,
              fullName: current.full_name,
              jobTitle: current.job_title,
              phone: current.phone,
              board: current.board,
            };
            return copyRich(signatureHtml(saved), signatureText(saved));
          }}
          signatureStep={
            <SignatureEditor
              key={current.id}
              row={current}
              isOwn={preview || current.local_part === mine}
              isAdmin={manage}
              showBoard={!preview && mine === WORLD_BOARD_OWNER}
              onSaved={refresh}
            />
          }
        />
      )}

      {manage && list.length > 0 && (
        <TeamTable
          rows={list}
          currentId={current?.id ?? null}
          onPick={setSelected}
          showBoard={mine === WORLD_BOARD_OWNER}
        />
      )}
    </div>
  );
}

function SignatureEditor({
  row,
  isOwn,
  isAdmin,
  showBoard,
  onSaved,
}: {
  row: SignatureRow;
  isOwn: boolean;
  isAdmin: boolean;
  showBoard: boolean;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(row.full_name);
  const [jobTitle, setJobTitle] = useState(row.job_title ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [board, setBoard] = useState<SignatureBoard>(row.board);
  const [copied, setCopied] = useState<string | null>(null);

  const input = { localPart: row.local_part, fullName, jobTitle, phone, board };
  const html = signatureHtml(input);
  const dirty =
    fullName !== row.full_name ||
    jobTitle !== (row.job_title ?? "") ||
    phone !== (row.phone ?? "") ||
    board !== row.board;

  const save = useMutation({
    mutationFn: async () => {
      const patch: Record<string, unknown> = { job_title: jobTitle, phone };
      if (isAdmin) Object.assign(patch, { full_name: fullName.trim() || row.full_name });
      if (isAdmin && showBoard) Object.assign(patch, { board });
      const res = await db.from("email_signatures").update(patch).eq("id", row.id);
      if (res.error) throw res.error;
    },
    onSuccess: onSaved,
  });

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 4000);
    return () => window.clearTimeout(t);
  }, [copied]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  async function copySignature() {
    const ok = await copyRich(html, signatureText(input));
    setCopied(
      ok
        ? "Handtekening gekopieerd. Plak ze nu in je mailprogramma (stap 3)."
        : "Kopiëren lukte niet: selecteer het voorbeeld en kopieer met de hand.",
    );
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(html);
      setCopied("HTML-code gekopieerd.");
    } catch {
      setCopied("Kopiëren lukte niet.");
    }
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-paper p-5">
        <div>
          <p className="text-lg font-semibold">
            {row.full_name}
            {!isOwn && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">(niet jij)</span>
            )}
          </p>
          <p className="text-sm text-muted-foreground">{signatureEmail(row.local_part)}</p>
        </div>
        {isAdmin && (
          <div className="space-y-1.5">
            <Label htmlFor="sig-name">Naam</Label>
            <Input id="sig-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="sig-title">Functie</Label>
          <Input
            id="sig-title"
            value={jobTitle}
            maxLength={80}
            placeholder="bv. Sales Advisor"
            onChange={(e) => setJobTitle(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            In het Engels, zoals de rest van de handtekening.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sig-phone">Telefoon</Label>
          <Input
            id="sig-phone"
            type="tel"
            value={phone}
            maxLength={30}
            placeholder="+32 470 12 34 56"
            onChange={(e) => setPhone(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Met landcode, zo getoond als je het typt. Leeg laten: geen telefoonregel.
          </p>
        </div>
        {isAdmin && showBoard && (
          <div className="space-y-1.5">
            <Label htmlFor="sig-board">Vertrekbord</Label>
            <select
              id="sig-board"
              value={board}
              onChange={(e) => setBoard(e.target.value as SignatureBoard)}
              className="h-9 w-full border border-input bg-white px-2 text-sm"
            >
              {(Object.keys(BOARD_LABELS) as SignatureBoard[]).map((b) => (
                <option key={b} value={b}>
                  {BOARD_LABELS[b]}
                </option>
              ))}
            </select>
          </div>
        )}
        {save.error && <ErrorLine error={save.error} />}
        {save.isSuccess && !dirty && <p className="text-sm text-gold-ink">Opgeslagen.</p>}
        <Button type="submit" disabled={save.isPending || !dirty}>
          {save.isPending ? "Bezig…" : "Opslaan"}
        </Button>
      </form>

      <div>
        <div className="rounded-2xl bg-paper p-5">
          <p className="text-sm font-semibold">Voorbeeld</p>
          <iframe
            title="Voorbeeld van de handtekening"
            className="mt-2 h-[300px] w-full rounded-xl border-0 bg-white"
            sandbox=""
            srcDoc={`<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;700&display=swap"></head><body style="margin:0;padding:0 4px">${html}</body></html>`}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" onClick={() => void copySignature()}>
              Kopieer handtekening
            </Button>
            <Button type="button" variant="outline" onClick={() => void copyCode()}>
              Kopieer HTML-code
            </Button>
          </div>
          {copied && <p className="mt-3 text-sm text-gold-ink">{copied}</p>}
          {dirty && (
            <p className="mt-3 text-xs text-muted-foreground">
              Het voorbeeld toont je wijzigingen al. Vergeet niet op Opslaan te klikken.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TeamTable({
  rows,
  currentId,
  onPick,
  showBoard,
}: {
  rows: SignatureRow[];
  currentId: string | null;
  onPick: (id: string) => void;
  showBoard: boolean;
}) {
  const missing = rows.filter((r) => r.active && (!r.job_title || !r.phone)).length;
  const [invite, setInvite] = useState<{
    row: SignatureRow;
    link: string;
    existing: boolean;
  } | null>(null);

  // Follow-up per person: link made, link opened (= logged in), own signature saved.
  const status = useQuery({
    queryKey: ["pms", "email-signatures", "invite-status"],
    queryFn: async () => {
      const rows = await getTeamInviteStatus();
      return new Map(rows.map((r) => [r.localPart, r]));
    },
  });

  const makeLink = useMutation({
    mutationFn: async (row: SignatureRow) => {
      const res = await createTeamInviteLink({
        data: {
          localPart: row.local_part,
          fullName: row.full_name,
          redirectTo: `${window.location.origin}/pms-admin/account`,
        },
      });
      return { row, link: res.link, existing: res.existing };
    },
    onSuccess: (res) => {
      setInvite(res);
      void status.refetch();
    },
  });

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-light tracking-[-0.02em]">Team</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {missing === 0
          ? "Iedereen heeft een functie en een telefoonnummer."
          : `${missing} van ${rows.length} nog zonder functie of telefoonnummer.`}{" "}
        Klik op een naam om die handtekening te bekijken of aan te passen.
      </p>
      <div className="mt-4 overflow-x-auto bg-white">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Naam</th>
              <th className="px-4 py-2 font-medium">E-mail</th>
              <th className="px-4 py-2 font-medium">Functie</th>
              <th className="px-4 py-2 font-medium">Telefoon</th>
              {showBoard && <th className="px-4 py-2 font-medium">Bord</th>}
              <th className="px-4 py-2 font-medium">Uitnodiging</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr
                  className={`border-b border-line last:border-0 ${r.id === currentId ? "bg-paper" : ""}`}
                >
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      className="text-left underline-offset-4 hover:underline"
                      onClick={() => {
                        onPick(r.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      {r.full_name}
                    </button>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {signatureEmail(r.local_part)}
                  </td>
                  <td className="px-4 py-2">{r.job_title || <Missing />}</td>
                  <td className="px-4 py-2">{r.phone || <Missing />}</td>
                  {showBoard && (
                    <td className="px-4 py-2 text-muted-foreground">{BOARD_LABELS[r.board]}</td>
                  )}
                  <td className="px-4 py-2 whitespace-nowrap">
                    <InviteState state={status.data?.get(r.local_part)} />
                    <button
                      type="button"
                      className="text-xs underline underline-offset-4 disabled:opacity-50"
                      disabled={makeLink.isPending}
                      onClick={() => makeLink.mutate(r)}
                    >
                      {makeLink.isPending && makeLink.variables?.id === r.id
                        ? "Bezig…"
                        : "Uitnodigingslink"}
                    </button>
                  </td>
                </tr>
                {invite?.row.id === r.id && (
                  <tr className="border-b border-line bg-paper">
                    <td colSpan={showBoard ? 6 : 5} className="px-4 py-2 whitespace-normal">
                      <InvitePanel {...invite} onClose={() => setInvite(null)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {makeLink.error && <ErrorLine error={makeLink.error} />}
    </div>
  );
}

const SHORT_DATE = new Intl.DateTimeFormat("nl-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Brussels",
});

function when(iso: string): string {
  return SHORT_DATE.format(new Date(iso));
}

/** Where one team member stands: no login yet, link made, link opened, signature saved. */
function InviteState({
  state,
}: {
  state:
    | {
        linkAt: string | null;
        lastSignInAt: string | null;
        signatureAt: string | null;
        openedAt: string | null;
      }
    | undefined;
}) {
  let text = "nog geen link";
  let title = "Er is nog geen uitnodigingslink gemaakt.";
  let tone = "text-muted-foreground";
  if (state?.signatureAt) {
    text = `handtekening ingevuld ${when(state.signatureAt)}`;
    title = "Heeft zelf functie of telefoon opgeslagen.";
    tone = "text-[#2e7d4f]";
  } else if (state?.openedAt) {
    text = `link geopend ${when(state.openedAt)}`;
    title = "Heeft de uitnodiging geopend, maar de handtekening nog niet zelf opgeslagen.";
    tone = "text-foreground";
  } else if (state?.lastSignInAt && (!state.linkAt || state.lastSignInAt >= state.linkAt)) {
    text = `ingelogd ${when(state.lastSignInAt)}`;
    title = "Is ingelogd, maar heeft de handtekening nog niet zelf opgeslagen.";
    tone = "text-foreground";
  } else if (state?.linkAt) {
    text = `link gemaakt ${when(state.linkAt)}, nog niet geopend`;
    title = state.lastSignInAt
      ? `Laatst ingelogd ${when(state.lastSignInAt)}, vóór de nieuwste link.`
      : "Heeft nog nooit ingelogd.";
  } else if (state?.lastSignInAt) {
    text = `ingelogd ${when(state.lastSignInAt)}`;
    title = "Heeft al een login.";
  }
  return (
    <span className={`mr-3 text-xs ${tone}`} title={title}>
      {text}
    </span>
  );
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/** The personal link plus a ready WhatsApp message; nothing is sent from the PMS. */
function InvitePanel({
  row,
  link,
  existing,
  onClose,
}: {
  row: SignatureRow;
  link: string;
  existing: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [link]);
  const message = [
    `Hoi ${firstName(row.full_name)}, we stappen over naar ons .com-adres: vanaf nu mail je als ${signatureEmail(row.local_part)}. Je .be-adres blijft werken, alles komt in dezelfde inbox.`,
    "",
    `1. Open deze persoonlijke link en kies een wachtwoord voor ons PMS: ${link}`,
    "2. Kies daar je mailprogramma (Gmail, Apple Mail of Outlook) en volg de 4 stappen: je .com-adres als standaard instellen om te versturen, je functie en gsm-nummer invullen, de nieuwe e-mailhandtekening kopiëren en controleren of alles werkt.",
    "",
    "De link werkt 7 dagen. Is hij verlopen, laat het me weten, dan stuur ik een nieuwe.",
  ].join("\n");
  const digits = toWhatsAppDigits(row.phone);
  const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied("Kopiëren lukte niet: selecteer de tekst en kopieer met de hand.");
    }
  }

  return (
    <div ref={panelRef} className="my-2 max-w-2xl space-y-3 bg-white p-5 text-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">Uitnodiging voor {row.full_name}</p>
          <p className="text-xs text-muted-foreground">
            {existing
              ? "Heeft al een login: deze link laat een nieuw wachtwoord kiezen."
              : "Login aangemaakt zonder toegang tot de rest van het PMS. Er is geen mail verstuurd."}{" "}
            Een nieuwe link maakt de vorige ongeldig.
          </p>
        </div>
        <button type="button" className="text-xs underline underline-offset-4" onClick={onClose}>
          Sluiten
        </button>
      </div>
      <textarea
        readOnly
        value={message}
        rows={10}
        className="w-full border border-input bg-paper p-3 text-xs leading-relaxed"
      />
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => void copy(message, "WhatsApp-bericht gekopieerd.")}>
          Kopieer bericht
        </Button>
        <Button type="button" variant="outline" asChild>
          <a href={waUrl} target="_blank" rel="noreferrer">
            Open in WhatsApp
          </a>
        </Button>
        <Button type="button" variant="outline" onClick={() => void copy(link, "Link gekopieerd.")}>
          Kopieer alleen de link
        </Button>
      </div>
      {!digits && (
        <p className="text-xs text-muted-foreground">
          Geen telefoonnummer bekend: WhatsApp vraagt zelf naar wie je het stuurt.
        </p>
      )}
      {copied && <p className="text-gold-ink">{copied}</p>}
    </div>
  );
}

/** wa.me wants the number with country code, digits only; empty = choose in WhatsApp. */
function toWhatsAppDigits(phone: string | null): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `32${digits.slice(1)}`;
  return digits;
}

function Missing() {
  return <span className="text-destructive">ontbreekt</span>;
}

function ErrorLine({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : JSON.stringify(error);
  return <p className="text-sm text-destructive">{msg}</p>;
}

function MissingTable({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : JSON.stringify(error);
  const missing = /does not exist|schema cache|relation/i.test(msg);
  return (
    <div className="mt-6 border border-destructive/40 bg-white p-4 text-sm">
      {missing
        ? "Nog niet beschikbaar: laat db/pms/100_email_signatures.sql uitvoeren in AI Studio."
        : `Fout bij het laden: ${msg}`}
    </div>
  );
}

/** Copies the signature with its layout (for pasting into a mail program), text as fallback. */
async function copyRich(html: string, text: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {
    // Fall through to the selection copy below.
  }
  // Older browsers: render the signature off-screen, select it and copy the selection.
  const box = document.createElement("div");
  box.innerHTML = html;
  box.style.position = "fixed";
  box.style.left = "-10000px";
  box.style.top = "0";
  document.body.appendChild(box);
  try {
    const range = document.createRange();
    range.selectNodeContents(box);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const ok = document.execCommand("copy");
    sel?.removeAllRanges();
    return ok;
  } catch {
    return false;
  } finally {
    box.remove();
  }
}
