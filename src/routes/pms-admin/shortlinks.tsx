import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import qrcode from "qrcode-generator";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";

export const Route = createFileRoute("/pms-admin/shortlinks")({
  component: ShortlinksPage,
});

/**
 * PMS → Shortlinks (db/pms/104): links on goldestat.es with click statistics, built after
 * Rebrandly (link builder, UTM builder, QR code, expiry, tags, reports). goldestat.es/<code>
 * redirects (src/lib/shortlinks.server.ts) and saves one click row: country, device, source
 * site, language, QR or not, bot or not. Never an IP address.
 *
 * Codes are public and easy to guess: never point a shortlink at a login link. Invitations
 * use goldestat.es/u/<random code> (Team table on the signatures page).
 */

const SHORT = "goldestat.es";
const CODE_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const RESERVED = new Set(["u", "s", "api", "pms-admin", "uitnodiging"]);
const CHANNELS = [
  "handtekening",
  "whatsapp",
  "social",
  "video",
  "advertentie",
  "mail",
  "drukwerk",
  "event",
  "reviews",
  "intern",
  "andere",
];

interface ShortLink {
  id: number;
  code: string;
  target_url: string;
  title: string | null;
  channel: string | null;
  owner_name: string | null;
  tags: string[];
  notes: string | null;
  favorite: boolean;
  add_utm: boolean;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  expires_at: string | null;
  expired_url: string | null;
  active: boolean;
  source: "pms" | "rebrandly";
  click_count: number;
  imported_clicks: number;
  last_click_at: string | null;
  created_at: string;
}

interface Click {
  link_id: number;
  clicked_at: string;
  country: string | null;
  device: string | null;
  referrer_host: string | null;
  language: string | null;
  via_qr: boolean;
  is_bot: boolean;
  region: string | null;
  city: string | null;
  os: string | null;
  browser: string | null;
  app: string | null;
  repeat_click: boolean;
}

interface History {
  code: string;
  dimension: "month" | "country" | "device" | "os" | "language";
  key: string;
  clicks: number;
}

type Draft = Omit<
  ShortLink,
  "id" | "source" | "click_count" | "imported_clicks" | "last_click_at" | "created_at"
> & { id?: number };

const EMPTY: Draft = {
  code: "",
  target_url: "",
  title: "",
  channel: "",
  owner_name: "",
  tags: [],
  notes: "",
  favorite: false,
  add_utm: true,
  utm_source: "",
  utm_medium: "",
  utm_campaign: "",
  utm_content: "",
  utm_term: "",
  expires_at: null,
  expired_url: "",
  active: true,
};

const nf = (n: number) => n.toLocaleString("nl-BE");
const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("nl-BE", {
        timeZone: "Europe/Brussels",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "–";
const shortUrl = (code: string) => `https://${SHORT}/${code}`;
const blank = (s: string | null | undefined) => (s?.trim() ? s.trim() : null);

/** "Daily Task formulier!" → "daily-task-formulier" */
function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

/** Short random code without look-alike characters (0/o, 1/l). */
function randomCode(length = 6): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => chars[b % chars.length]).join("");
}

/** The address a visitor really lands on (same rules as src/lib/shortlinks.server.ts). */
function finalUrl(d: Draft): string {
  let url: URL;
  try {
    url = new URL(d.target_url);
  } catch {
    return d.target_url;
  }
  if (!d.add_utm || !/(^|\.)gold-estates\.com$/.test(url.hostname)) return url.toString();
  if ([...url.searchParams.keys()].some((k) => k.startsWith("utm_"))) return url.toString();
  url.searchParams.set("utm_source", blank(d.utm_source) ?? "goldestat.es");
  url.searchParams.set("utm_medium", blank(d.utm_medium) ?? "shortlink");
  url.searchParams.set("utm_campaign", blank(d.utm_campaign) ?? (d.code || "<code>"));
  if (blank(d.utm_content)) url.searchParams.set("utm_content", d.utm_content!.trim());
  if (blank(d.utm_term)) url.searchParams.set("utm_term", d.utm_term!.trim());
  return url.toString();
}

function ShortlinksPage() {
  const auth = usePmsAuth();
  const [tab, setTab] = useState<"links" | "stats" | "import">("links");
  const [editing, setEditing] = useState<Draft | null>(null);
  const [qrFor, setQrFor] = useState<ShortLink | null>(null);
  const [statsFor, setStatsFor] = useState<ShortLink | null>(null);

  const links = useQuery({
    queryKey: ["pms", "shortlinks"],
    queryFn: async () => {
      const { data, error } = await db
        .from("short_links")
        .select("*")
        .order("favorite", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ShortLink[];
    },
  });

  if (!auth.can("shortlinks"))
    return (
      <div className="wrap py-12 text-sm text-muted-foreground">
        Je hebt geen toegang tot Shortlinks. Vraag Bruno om het recht &quot;Shortlinks
        beheren&quot;.
      </div>
    );

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Groei</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Shortlinks</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Korte links op <strong>{SHORT}</strong> voor handtekeningen, video&apos;s, flyers, ads en
        WhatsApp. Elke klik wordt geteld (land, toestel, bron, taal, QR-code). Links naar
        gold-estates.com krijgen automatisch UTM-codes, zodat GA4 en de leads tonen waar iemand
        vandaan kwam. Een code is publiek en te raden: zet hier nooit een inloglink.
      </p>

      {links.error != null && (
        <p className="mt-4 border border-destructive/40 bg-white p-4 text-sm">
          Nog niet beschikbaar: laat db/pms/104_short_links.sql uitvoeren in AI Studio.
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        {(
          [
            ["links", "Links"],
            ["stats", "Statistiek"],
            ["import", "Importeren"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setStatsFor(null);
            }}
            className={`border px-3 py-1.5 ${tab === key ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setTab("links");
            setEditing({ ...EMPTY });
          }}
          className="ml-auto border border-gold bg-gold px-3 py-1.5 text-ink"
        >
          + Nieuwe shortlink
        </button>
      </div>

      {editing && (
        <Editor draft={editing} existing={links.data ?? []} onClose={() => setEditing(null)} />
      )}

      {tab === "links" && !statsFor && (
        <LinkList
          links={links.data ?? []}
          loading={links.isLoading}
          onEdit={(l) => setEditing({ ...l, tags: l.tags ?? [] })}
          onQr={setQrFor}
          onStats={(l) => setStatsFor(l)}
        />
      )}
      {tab === "links" && statsFor && (
        <Stats link={statsFor} links={links.data ?? []} onBack={() => setStatsFor(null)} />
      )}
      {tab === "stats" && <Stats link={null} links={links.data ?? []} />}
      {tab === "import" && <Import existing={links.data ?? []} />}

      {qrFor && <QrDialog link={qrFor} onClose={() => setQrFor(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ list */

function LinkList({
  links,
  loading,
  onEdit,
  onQr,
  onStats,
}: {
  links: ShortLink[];
  loading: boolean;
  onEdit: (l: ShortLink) => void;
  onQr: (l: ShortLink) => void;
  onStats: (l: ShortLink) => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [channel, setChannel] = useState("");
  const [tag, setTag] = useState("");
  const [state, setState] = useState<"all" | "active" | "off" | "fav">("active");
  const [copied, setCopied] = useState<string | null>(null);

  const toggle = useMutation({
    mutationFn: async (patch: { id: number } & Partial<ShortLink>) => {
      const { id, ...rest } = patch;
      const { error } = await db.from("short_links").update(rest).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "shortlinks"] }),
  });

  const tags = useMemo(() => [...new Set(links.flatMap((l) => l.tags ?? []))].sort(), [links]);
  const channels = useMemo(
    () => [...new Set(links.map((l) => l.channel).filter(Boolean) as string[])].sort(),
    [links],
  );
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return links.filter(
      (l) =>
        (!term ||
          [l.code, l.title, l.target_url, l.owner_name, l.notes]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(term))) &&
        (!channel || l.channel === channel) &&
        (!tag || (l.tags ?? []).includes(tag)) &&
        (state === "all" ||
          (state === "active" && l.active) ||
          (state === "off" && !l.active) ||
          (state === "fav" && l.favorite)),
    );
  }, [links, q, channel, tag, state]);

  const total = links.reduce((n, l) => n + l.click_count, 0);
  const copy = async (code: string) => {
    await navigator.clipboard.writeText(shortUrl(code)).catch(() => {});
    setCopied(code);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
        {[
          ["Links", links.length],
          ["Actief", links.filter((l) => l.active).length],
          ["Klikken (eigen telling)", total],
          ["Klikken vroeger (Rebrandly)", links.reduce((n, l) => n + l.imported_clicks, 0)],
        ].map(([label, value]) => (
          <div key={label} className="bg-white px-4 py-3">
            <div className="label text-muted-foreground">{label}</div>
            <div className="num mt-1 text-2xl font-light">{loading ? "…" : nf(Number(value))}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Zoek op code, titel, doel of eigenaar…"
          className="w-72 bg-white"
        />
        <select
          value={state}
          onChange={(e) => setState(e.target.value as typeof state)}
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Status"
        >
          <option value="active">Actief</option>
          <option value="off">Uitgezet</option>
          <option value="fav">Favorieten</option>
          <option value="all">Alle</option>
        </select>
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Kanaal"
        >
          <option value="">Alle kanalen</option>
          {channels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          className="h-9 border border-input bg-white px-3 text-sm"
          aria-label="Tag"
        >
          <option value="">Alle tags</option>
          {tags.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>

      <div className="mt-5 overflow-x-auto bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Shortlink</th>
              <th className="px-3 py-2 font-medium">Kanaal · tags</th>
              <th className="px-3 py-2 text-right font-medium">Klikken</th>
              <th className="px-3 py-2 font-medium">Laatste klik</th>
              <th className="px-3 py-2 text-center font-medium">Actief</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const expired = l.expires_at && Date.parse(l.expires_at) < Date.now();
              return (
                <tr key={l.id} className="border-b border-line align-top last:border-0">
                  <td className="max-w-[420px] px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        title={l.favorite ? "Favoriet" : "Markeer als favoriet"}
                        onClick={() => toggle.mutate({ id: l.id, favorite: !l.favorite })}
                        className={l.favorite ? "text-gold-ink" : "text-line"}
                      >
                        ★
                      </button>
                      <span className="font-medium">
                        {SHORT}/{l.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copy(l.code)}
                        className="text-xs text-muted-foreground underline"
                      >
                        {copied === l.code ? "gekopieerd" : "kopieer"}
                      </button>
                      {expired && <span className="text-xs text-red-700">verlopen</span>}
                    </div>
                    {l.title && <div className="mt-0.5">{l.title}</div>}
                    <div
                      className="mt-0.5 truncate text-xs text-muted-foreground"
                      title={l.target_url}
                    >
                      → {l.target_url}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <div>{l.channel || "–"}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(l.tags ?? []).map((t) => (
                        <span key={t} className="border border-line px-1.5 py-0.5">
                          {t}
                        </span>
                      ))}
                    </div>
                    {l.owner_name && (
                      <div className="mt-1 text-muted-foreground">van {l.owner_name}</div>
                    )}
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {nf(l.click_count)}
                    {l.imported_clicks > 0 && (
                      <div className="text-xs text-muted-foreground">
                        + {nf(l.imported_clicks)} vroeger
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">{day(l.last_click_at)}</td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={l.active}
                      onChange={() => toggle.mutate({ id: l.id, active: !l.active })}
                      aria-label={`${l.code} actief`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-xs">
                    <button type="button" className="underline" onClick={() => onStats(l)}>
                      Statistiek
                    </button>{" "}
                    ·{" "}
                    <button type="button" className="underline" onClick={() => onQr(l)}>
                      QR
                    </button>{" "}
                    ·{" "}
                    <button type="button" className="underline" onClick={() => onEdit(l)}>
                      Bewerken
                    </button>
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Geen shortlinks gevonden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- editor */

function Editor({
  draft,
  existing,
  onClose,
}: {
  draft: Draft;
  existing: ShortLink[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [d, setD] = useState<Draft>(draft);
  const [tagText, setTagText] = useState((draft.tags ?? []).join(", "));
  const [showUtm, setShowUtm] = useState(
    Boolean(draft.utm_source || draft.utm_medium || draft.utm_campaign || draft.utm_content),
  );
  const [warning, setWarning] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const code = d.code.trim().toLowerCase();
  const taken = existing.some((l) => l.code === code && l.id !== d.id);
  const codeError = !code
    ? null
    : !CODE_RE.test(code)
      ? "Alleen kleine letters, cijfers en streepjes (max. 63)."
      : RESERVED.has(code)
        ? "Deze code is gereserveerd."
        : taken
          ? "Deze code bestaat al."
          : null;
  let targetError: string | null = null;
  try {
    const u = new URL(d.target_url);
    if (!/^https?:$/.test(u.protocol)) targetError = "Begin met https://";
    else if (/\/pms-admin\/|access_token|token_hash|\/auth\/v1\/verify/i.test(d.target_url))
      targetError = "Een inloglink hoort niet achter een shortlink (te raden).";
  } catch {
    targetError = d.target_url ? "Geen geldig adres." : null;
  }

  const save = useMutation({
    mutationFn: async () => {
      // A real page on gold-estates.com always wins over a shortlink with the same code.
      if (!d.id || code !== draft.code) {
        const res = await fetch(`/${code}`, { redirect: "manual" }).catch(() => null);
        if (res?.ok) throw new Error(`gold-estates.com/${code} is al een pagina van de site.`);
      }
      const row = {
        code,
        target_url: d.target_url.trim(),
        title: blank(d.title),
        channel: blank(d.channel),
        owner_name: blank(d.owner_name),
        tags: tagText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        notes: blank(d.notes),
        favorite: d.favorite,
        add_utm: d.add_utm,
        utm_source: blank(d.utm_source),
        utm_medium: blank(d.utm_medium),
        utm_campaign: blank(d.utm_campaign),
        utm_content: blank(d.utm_content),
        utm_term: blank(d.utm_term),
        expires_at: d.expires_at || null,
        expired_url: blank(d.expired_url),
        active: d.active,
      };
      const res = d.id
        ? await db.from("short_links").update(row).eq("id", d.id)
        : await db.from("short_links").insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["pms", "shortlinks"] });
      onClose();
    },
    onError: (e) => setWarning(e instanceof Error ? e.message : String(e)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await db.from("short_links").delete().eq("id", d.id!);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["pms", "shortlinks"] });
      onClose();
    },
  });

  const field = "mt-1 w-full border border-input bg-white px-3 py-2 text-sm";
  const canSave = code && !codeError && d.target_url && !targetError && !save.isPending;

  return (
    <section className="mt-6 border border-line bg-white p-4 md:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">
          {d.id ? `${SHORT}/${draft.code} bewerken` : "Nieuwe shortlink"}
        </h2>
        <button type="button" onClick={onClose} className="text-sm underline">
          Sluiten
        </button>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="block text-sm md:col-span-2">
          Doeladres
          <input
            className={field}
            value={d.target_url}
            onChange={(e) => set("target_url", e.target.value)}
            placeholder="https://gold-estates.com/…"
          />
          {targetError && <span className="text-xs text-red-700">{targetError}</span>}
        </label>

        <label className="block text-sm">
          Korte link
          <div className="mt-1 flex">
            <span className="border border-r-0 border-input bg-paper px-3 py-2 text-sm text-muted-foreground">
              {SHORT}/
            </span>
            <input
              className="w-full border border-input bg-white px-3 py-2 text-sm"
              value={d.code}
              onChange={(e) => set("code", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
              placeholder="pieter"
            />
          </div>
          <div className="mt-1 flex flex-wrap gap-2 text-xs">
            <button type="button" className="underline" onClick={() => set("code", randomCode())}>
              Willekeurig
            </button>
            <button
              type="button"
              className="underline"
              disabled={!d.title}
              onClick={() => set("code", slugify(d.title ?? ""))}
            >
              Uit de titel
            </button>
            <button
              type="button"
              className="underline"
              disabled={!d.target_url || Boolean(targetError)}
              onClick={() => {
                try {
                  const u = new URL(d.target_url);
                  const last = u.pathname.split("/").filter(Boolean).pop() ?? u.hostname;
                  set("code", slugify(last.replace(/-i\d+$/, "")));
                } catch {
                  /* ignore */
                }
              }}
            >
              Uit het doeladres
            </button>
          </div>
          {codeError && <span className="text-xs text-red-700">{codeError}</span>}
        </label>

        <label className="block text-sm">
          Titel (voor jezelf)
          <input
            className={field}
            value={d.title ?? ""}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>

        <label className="block text-sm">
          Kanaal
          <input
            className={field}
            list="shortlink-channels"
            value={d.channel ?? ""}
            onChange={(e) => set("channel", e.target.value.toLowerCase())}
          />
          <datalist id="shortlink-channels">
            {CHANNELS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="block text-sm">
          Eigenaar
          <input
            className={field}
            value={d.owner_name ?? ""}
            onChange={(e) => set("owner_name", e.target.value)}
            placeholder="bv. Pieter"
          />
        </label>

        <label className="block text-sm">
          Tags (komma tussen)
          <input
            className={field}
            value={tagText}
            onChange={(e) => setTagText(e.target.value)}
            placeholder="dubai, infotrip"
          />
        </label>

        <label className="block text-sm">
          Notities
          <input
            className={field}
            value={d.notes ?? ""}
            onChange={(e) => set("notes", e.target.value)}
          />
        </label>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <button type="button" className="text-sm font-medium" onClick={() => setShowUtm((v) => !v)}>
          {showUtm ? "▾" : "▸"} UTM-codes (voor GA4 en leads)
        </button>
        {showUtm && (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <label className="flex items-center gap-2 text-sm md:col-span-3">
              <input
                type="checkbox"
                checked={d.add_utm}
                onChange={(e) => set("add_utm", e.target.checked)}
              />
              UTM-codes toevoegen bij links naar gold-estates.com
            </label>
            {(
              [
                ["utm_source", "Bron", "goldestat.es"],
                ["utm_medium", "Medium", "shortlink"],
                ["utm_campaign", "Campagne", code || "de code"],
                ["utm_content", "Inhoud", "bv. video-pieter"],
                ["utm_term", "Term", ""],
              ] as const
            ).map(([key, label, ph]) => (
              <label key={key} className="block text-sm">
                {label}
                <input
                  className={field}
                  disabled={!d.add_utm}
                  value={d[key] ?? ""}
                  onChange={(e) => set(key, e.target.value)}
                  placeholder={ph}
                />
              </label>
            ))}
          </div>
        )}
        {d.target_url && !targetError && (
          <p className="mt-3 break-all text-xs text-muted-foreground">
            Bezoekers komen op: {finalUrl({ ...d, code })}
          </p>
        )}
      </div>

      <div className="mt-5 grid gap-4 border-t border-line pt-4 md:grid-cols-3">
        <label className="block text-sm">
          Vervalt op (optioneel)
          <input
            type="datetime-local"
            className={field}
            value={d.expires_at ? d.expires_at.slice(0, 16) : ""}
            onChange={(e) =>
              set("expires_at", e.target.value ? new Date(e.target.value).toISOString() : null)
            }
          />
        </label>
        <label className="block text-sm md:col-span-2">
          Daarna naar (leeg = homepage)
          <input
            className={field}
            value={d.expired_url ?? ""}
            onChange={(e) => set("expired_url", e.target.value)}
            placeholder="https://gold-estates.com/…"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.active}
            onChange={(e) => set("active", e.target.checked)}
          />
          Actief
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.favorite}
            onChange={(e) => set("favorite", e.target.checked)}
          />
          Favoriet
        </label>
      </div>

      {warning && <p className="mt-4 text-sm text-red-700">{warning}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!canSave}
          onClick={() => {
            setWarning(null);
            save.mutate();
          }}
          className="border border-ink bg-ink px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {save.isPending ? "Bewaren…" : "Bewaren"}
        </button>
        {d.id && (
          <button
            type="button"
            className="text-sm text-red-700 underline"
            onClick={() => {
              if (
                window.confirm(
                  `${SHORT}/${draft.code} en alle klikken verwijderen? Uitzetten bewaart de statistiek.`,
                )
              )
                remove.mutate();
            }}
          >
            Verwijderen
          </button>
        )}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- stats */

const COUNTRY = new Intl.DisplayNames(["nl"], { type: "region" });
const LANGUAGE = new Intl.DisplayNames(["nl"], { type: "language" });
const OS: Record<string, string> = {
  ios: "iOS",
  android: "Android",
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  chromeos: "ChromeOS",
};

function histTotals(hist: History[]): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const h of hist.filter((x) => x.dimension === "month"))
    m.set(h.code, (m.get(h.code) ?? 0) + h.clicks);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const DEVICE: Record<string, string> = {
  mobile: "Smartphone",
  tablet: "Tablet",
  desktop: "Computer",
};

function Top({
  title,
  rows,
  limit = 8,
}: {
  title: string;
  rows: Array<[string, number]>;
  limit?: number;
}) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="border border-line bg-white">
      <h3 className="border-b border-line px-4 py-2 text-sm font-medium">{title}</h3>
      <ul className="px-4 py-2">
        {rows.length === 0 && <li className="py-1 text-sm text-muted-foreground">Nog niets.</li>}
        {rows.slice(0, limit).map(([label, n]) => (
          <li
            key={label}
            className="grid grid-cols-[1fr_90px_40px] items-center gap-2 py-1 text-sm"
          >
            <span className="truncate">{label}</span>
            <span className="h-2 bg-paper">
              <span className="block h-2 bg-gold" style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="num text-right">{nf(n)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function count<T>(items: T[], key: (x: T) => string | null): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const x of items) {
    const k = key(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function Stats({
  link,
  links,
  onBack,
}: {
  link: ShortLink | null;
  links: ShortLink[];
  onBack?: () => void;
}) {
  const [days, setDays] = useState(30);
  const clicks = useQuery({
    queryKey: ["pms", "shortlink-clicks", link?.id ?? "all", days],
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86_400_000).toISOString();
      let q = db
        .from("short_link_clicks")
        .select(
          "link_id, clicked_at, country, device, referrer_host, language, via_qr, is_bot, region, city, os, browser, app, repeat_click",
        )
        .gte("clicked_at", since)
        .order("clicked_at", { ascending: false })
        .limit(10_000);
      if (link) q = q.eq("link_id", link.id);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Click[];
    },
  });

  const history = useQuery({
    queryKey: ["pms", "shortlink-history", link?.code ?? "all"],
    queryFn: async () => {
      let q = db.from("short_link_history").select("code, dimension, key, clicks");
      if (link) q = q.eq("code", link.code);
      const { data, error } = await q;
      if (error) return [] as History[];
      return (data ?? []) as History[];
    },
  });
  const hist = history.data ?? [];
  const histBy = (dim: History["dimension"], label: (k: string) => string) => {
    const m = new Map<string, number>();
    for (const h of hist.filter((x) => x.dimension === dim))
      m.set(label(h.key), (m.get(label(h.key)) ?? 0) + h.clicks);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const histTotal = hist.filter((h) => h.dimension === "month").reduce((n, h) => n + h.clicks, 0);
  const lastClick = link
    ? link.last_click_at
    : (links
        .map((l) => l.last_click_at)
        .filter(Boolean)
        .sort()
        .pop() ?? null);

  const all = clicks.data ?? [];
  const human = all.filter((c) => !c.is_bot);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const dayKey = (iso: string) =>
    new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });
  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (let i = days - 1; i >= 0; i--)
      m.set(
        new Date(Date.now() - i * 86_400_000).toLocaleDateString("sv-SE", {
          timeZone: "Europe/Brussels",
        }),
        0,
      );
    for (const c of human) {
      const k = dayKey(c.clicked_at);
      if (m.has(k)) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()];
  }, [human, days]);
  const maxDay = Math.max(1, ...perDay.map(([, n]) => n));
  const byCode = new Map(links.map((l) => [l.id, l.code]));
  const hours = count(
    human,
    (c) =>
      String(
        new Date(c.clicked_at).toLocaleString("nl-BE", {
          timeZone: "Europe/Brussels",
          hour: "2-digit",
          hourCycle: "h23",
        }),
      ).padStart(2, "0") + ":00",
  );
  const weekdays = count(human, (c) =>
    new Date(c.clicked_at).toLocaleDateString("nl-BE", {
      timeZone: "Europe/Brussels",
      weekday: "long",
    }),
  );

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {onBack && (
          <button type="button" onClick={onBack} className="mr-2 underline">
            ← Alle links
          </button>
        )}
        <h2 className="mr-auto text-lg font-medium">
          {link ? `${SHORT}/${link.code}` : "Alle shortlinks"}
        </h2>
        {[7, 30, 90, 365].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`border px-3 py-1.5 ${days === d ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
          >
            {d} dagen
          </button>
        ))}
      </div>
      {link && <p className="mt-1 break-all text-xs text-muted-foreground">→ {link.target_url}</p>}

      <div className="mt-4 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Klikken", human.length],
          ["Via QR-code", human.filter((c) => c.via_qr).length],
          ["Vandaag", human.filter((c) => dayKey(c.clicked_at) === today).length],
          ["Uniek (geen herhaling)", human.filter((c) => !c.repeat_click).length],
          ["Bots en linkvoorbeelden", all.length - human.length],
          ["Vroeger (Rebrandly)", histTotal],
        ].map(([label, value]) => (
          <div key={label} className="bg-white px-4 py-3">
            <div className="label text-muted-foreground">{label}</div>
            <div className="num mt-1 text-2xl font-light">
              {clicks.isLoading ? "…" : nf(Number(value))}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-2 text-sm text-muted-foreground">
        Laatste klik:{" "}
        {lastClick
          ? new Date(lastClick).toLocaleString("nl-BE", {
              timeZone: "Europe/Brussels",
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "nog geen"}
      </p>

      <section className="mt-6 border border-line bg-white p-4">
        <h3 className="text-sm font-medium">Klikken per dag</h3>
        <div className="mt-3 flex h-32 items-end gap-px">
          {perDay.map(([d, n]) => (
            <div
              key={d}
              title={`${d}: ${n}`}
              className="flex-1 bg-gold"
              style={{
                height: `${Math.max(n ? 4 : 1, (n / maxDay) * 100)}%`,
                opacity: n ? 1 : 0.25,
              }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{perDay[0]?.[0]}</span>
          <span>{perDay[perDay.length - 1]?.[0]}</span>
        </div>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {!link && (
          <Top title="Beste links" rows={count(human, (c) => byCode.get(c.link_id) ?? null)} />
        )}
        <Top
          title="Landen"
          rows={count(human, (c) =>
            c.country ? (COUNTRY.of(c.country) ?? c.country) : "Onbekend",
          )}
        />
        <Top title="Toestellen" rows={count(human, (c) => DEVICE[c.device ?? ""] ?? "Onbekend")} />
        <Top
          title="Bron (vorige site)"
          rows={count(human, (c) => c.referrer_host ?? "Direct of app")}
        />
        <Top
          title="Taal van de browser"
          rows={count(human, (c) =>
            c.language ? (LANGUAGE.of(c.language) ?? c.language) : "Onbekend",
          )}
        />
        <Top title="Dagen" rows={weekdays} />
        <Top title="Uren" rows={hours} />
        <Top
          title="Steden"
          rows={count(human, (c) =>
            c.city ? `${c.city}${c.country ? ` (${c.country})` : ""}` : null,
          )}
        />
        <Top
          title="Regio's"
          rows={count(human, (c) =>
            c.region ? `${c.region}${c.country ? ` (${c.country})` : ""}` : null,
          )}
        />
        <Top title="Besturingssysteem" rows={count(human, (c) => OS[c.os ?? ""] ?? c.os)} />
        <Top title="Browser" rows={count(human, (c) => c.browser)} />
        <Top title="Social app" rows={count(human, (c) => c.app)} />
        <Top
          title="Uniek of herhaald"
          rows={count(human, (c) =>
            c.repeat_click ? "Herhaalde klik (zelfde dag)" : "Unieke klik",
          )}
        />
      </div>

      {hist.length > 0 && (
        <section className="mt-8">
          <h3 className="text-base font-medium">Vroeger in Rebrandly ({nf(histTotal)} klikken)</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Overgenomen uit Rebrandly op 14 december 2026: klikken per maand, en per land, toestel,
            systeem en taal (Rebrandly gaf die als aandeel; hier omgerekend naar klikken).
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Top
              title="Per maand"
              limit={24}
              rows={histBy("month", (k) => k).sort((a, b) => b[0].localeCompare(a[0]))}
            />
            <Top title="Landen" rows={histBy("country", (k) => COUNTRY.of(k) ?? k)} />
            <Top title="Toestellen" rows={histBy("device", (k) => DEVICE[k] ?? k)} />
            <Top title="Besturingssysteem" rows={histBy("os", (k) => OS[k] ?? k)} />
            <Top
              title="Taal"
              rows={histBy("language", (k) => (k === "others" ? "Andere" : (LANGUAGE.of(k) ?? k)))}
            />
            {!link && <Top title="Per link" rows={histTotals(hist)} />}
          </div>
        </section>
      )}
      {all.length >= 10_000 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Alleen de laatste 10.000 klikken zijn meegeteld; kies een kortere periode.
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- QR */

function QrDialog({ link, onClose }: { link: ShortLink; onClose: () => void }) {
  const [dark, setDark] = useState("#1d1d1b");
  const url = `${shortUrl(link.code)}?qr=1`;
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    return qr
      .createSvgTag({ cellSize: 8, margin: 4, scalable: true })
      .replace(/fill="black"|fill="#000000"/g, `fill="${dark}"`);
  }, [url, dark]);

  const download = (type: "svg" | "png") => {
    const name = `qr-goldestates-${link.code}.${type}`;
    if (type === "svg") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      a.download = name;
      a.click();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 1200;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 1200, 1200);
      ctx.drawImage(img, 0, 0, 1200, 1200);
      const a = document.createElement("a");
      a.href = c.toDataURL("image/png");
      a.download = name;
      a.click();
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-sm bg-white p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="QR-code"
      >
        <h2 className="text-lg font-medium">QR-code</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {SHORT}/{link.code} · scans worden apart geteld.
        </p>
        <div className="mx-auto mt-4 w-56" dangerouslySetInnerHTML={{ __html: svg }} />
        <label className="mt-4 flex items-center gap-2 text-sm">
          Kleur
          <input type="color" value={dark} onChange={(e) => setDark(e.target.value)} />
          <button type="button" className="text-xs underline" onClick={() => setDark("#9a7b3c")}>
            goud
          </button>
          <button type="button" className="text-xs underline" onClick={() => setDark("#1d1d1b")}>
            zwart
          </button>
        </label>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="border border-ink bg-ink px-3 py-1.5 text-sm text-white"
            onClick={() => download("png")}
          >
            PNG
          </button>
          <button
            type="button"
            className="border border-line px-3 py-1.5 text-sm"
            onClick={() => download("svg")}
          >
            SVG (drukwerk)
          </button>
          <button type="button" className="ml-auto text-sm underline" onClick={onClose}>
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- import */

/** Splits one CSV line (commas or semicolons, quotes allowed). */
function csvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function Import({ existing }: { existing: ShortLink[] }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [result, setResult] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const first = lines[0] ?? "";
    const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
    const head = csvLine(first, sep).map((h) => h.toLowerCase());
    const hasHead = head.some((h) =>
      /slashtag|destination|short|code|doel|url|title|titel/.test(h),
    );
    const find = (re: RegExp) => head.findIndex((h) => re.test(h));
    const iCode = hasHead ? find(/slashtag|^code|back-?half/) : 0;
    const iShort = hasHead ? find(/short ?url|shorturl|branded/) : -1;
    const iDest = hasHead ? find(/destination|long ?url|doel|target/) : 1;
    const iTitle = hasHead ? find(/title|titel/) : 2;
    const iClicks = hasHead ? find(/clicks|klikken/) : -1;
    const fromRebrandly = head.some((h) => /slashtag|destination/.test(h));
    return lines.slice(hasHead ? 1 : 0).map((line) => {
      const cols = csvLine(line, sep);
      let code = (iCode >= 0 ? cols[iCode] : "") ?? "";
      const short = iShort >= 0 ? (cols[iShort] ?? "") : "";
      if (!code && short) code = short.split("/").pop() ?? "";
      const domainOk = !short || short.includes(SHORT);
      code = code.trim().toLowerCase();
      const target = (cols[iDest] ?? "").trim();
      const problem = !domainOk
        ? `ander domein (${short.split("/")[0]})`
        : !CODE_RE.test(code) || RESERVED.has(code)
          ? "ongeldige code"
          : !/^https?:\/\//.test(target)
            ? "geen doeladres"
            : existing.some((l) => l.code === code)
              ? "bestaat al"
              : null;
      return {
        code,
        target,
        title: iTitle >= 0 ? (cols[iTitle] ?? "") : "",
        clicks: iClicks >= 0 ? Number(cols[iClicks]) || 0 : 0,
        source: fromRebrandly ? ("rebrandly" as const) : ("pms" as const),
        problem,
      };
    });
  }, [text, existing]);
  const ok = parsed.filter((r) => !r.problem);

  const run = useMutation({
    mutationFn: async () => {
      const rows = ok.map((r) => ({
        code: r.code,
        target_url: r.target,
        title: r.title || null,
        source: r.source,
        imported_clicks: r.clicks,
        tags: ["import"],
      }));
      const { error } = await db.from("short_links").insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: async (n) => {
      setResult(`${n} shortlinks toegevoegd.`);
      setText("");
      await qc.invalidateQueries({ queryKey: ["pms", "shortlinks"] });
    },
    onError: (e) => setResult(e instanceof Error ? e.message : String(e)),
  });

  return (
    <section className="mt-6 border border-line bg-white p-4 md:p-6">
      <h2 className="text-lg font-medium">Links importeren</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Plak een CSV-export van Rebrandly, of eigen regels in de vorm{" "}
        <code>code,doeladres,titel</code>. Alleen links op {SHORT} worden overgenomen; bestaande
        codes worden overgeslagen. Klikken uit Rebrandly komen bij &quot;vroeger&quot;.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        className="mt-3 w-full border border-input p-3 font-mono text-xs"
        placeholder={
          "code,doeladres,titel\nbrochure-dubai,https://gold-estates.com/nl/gidsen/…,Brochure Dubai"
        }
      />
      {parsed.length > 0 && (
        <div className="mt-3 max-h-64 overflow-auto text-xs">
          <table className="w-full">
            <tbody>
              {parsed.map((r, i) => (
                <tr key={`${r.code}-${i}`} className="border-b border-line">
                  <td className="py-1 pr-2 font-medium">{r.code || "–"}</td>
                  <td className="max-w-[360px] truncate py-1 pr-2">{r.target}</td>
                  <td className={`py-1 ${r.problem ? "text-red-700" : "text-green-700"}`}>
                    {r.problem ?? "ok"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={!ok.length || run.isPending}
          onClick={() => run.mutate()}
          className="border border-ink bg-ink px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {ok.length} links importeren
        </button>
        {result && <span className="text-sm">{result}</span>}
      </div>
    </section>
  );
}
