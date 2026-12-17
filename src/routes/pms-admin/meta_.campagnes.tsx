import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronLeft,
  ChevronRight,
  Globe2,
  MoreHorizontal,
  Pause,
  Play,
  ThumbsUp,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Listing } from "@/data/gold-estates";
import { QUESTIONNAIRES, type Questionnaire } from "@/data/questionnaires";
import {
  CampaignVideo,
  SOCIAL_STYLES,
  TIERS,
  defaultNote,
  defaultPlus,
  variantInput,
  exportVideo,
  townLabel,
  type SocialStyle,
  type VideoCard,
  type VideoInput,
} from "@/components/pms/campaign-video";
import { LAYOUTS } from "@/components/pms/campaign-video-layouts";
import { getCampaignPreview } from "@/lib/questionnaire.functions";

export const Route = createFileRoute("/pms-admin/meta_/campagnes")({
  component: CampaignPreviewPage,
});

/**
 * PMS → Meta-advertenties → Campagne-preview: how the questionnaire campaign of each region looks
 * on Facebook, Instagram and LinkedIn, with real homes from the site (cheap to expensive). Every
 * button opens the live questionnaire with the UTM of that platform, so a test lead can be sent
 * from here. A mock-up only: nothing is published to Meta or LinkedIn.
 */
const SITE = "https://gold-estates.com";
const PAGE_NAME = "Gold Estates | International Investments";

const eur = (n: number) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
const fmt = (n: number) => new Intl.NumberFormat("nl-BE").format(n);

function landing(q: Questionnaire, source: string, content: string) {
  const p = new URLSearchParams({
    utm_source: source,
    utm_medium: "paid_social",
    utm_campaign: `vragenlijst_${q.formKey.replace("vragenlijst-", "")}`,
    utm_content: content,
  });
  return `${SITE}/nl-be/vragenlijst/${q.slug}?${p.toString()}`;
}

export function CampaignPreviewPage() {
  const [slug, setSlug] = useState(QUESTIONNAIRES[0]!.slug);
  const q = QUESTIONNAIRES.find((x) => x.slug === slug)!;
  const load = useServerFn(getCampaignPreview);
  const { data, isLoading } = useQuery({
    queryKey: ["campaign-preview", slug],
    queryFn: () => load({ data: { slug } }),
    staleTime: 5 * 60_000,
  });

  const total = data?.total ?? 0;
  const [edits, setEdits] = useState<Record<string, { plus?: string; note?: string }>>({});
  const cards: VideoCard[] = useMemo(
    () =>
      (data?.video ?? []).map((home, i) => ({
        home,
        tier: TIERS[i] ?? "",
        plus: edits[home.id]?.plus ?? defaultPlus(home),
        note: edits[home.id]?.note ?? defaultNote(home),
      })),
    [data, edits],
  );
  const input: VideoInput | null = data
    ? {
        region: q.regionName,
        total,
        cards,
        more: data.carousel.filter((h) => !data.video.some((v) => v.id === h.id)),
        places: data.places,
        date: new Date().toLocaleDateString("nl-BE", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      }
    : null;

  const textA = `We hebben alle ${fmt(total)} nieuwbouwwoningen aan de ${q.regionName} in ons aanbod bekeken en er 4 uitgekozen, van instap tot top.

In de video zie je per woning de vanafprijs, één echt pluspunt en één ding dat goed is om te weten.

Welke past bij jou? Beantwoord 8 korte vragen en je ziet meteen hoeveel woningen bij je passen. Gratis en vrijblijvend.

👉 Doe de check`;
  const textCarousel = `Van ${data?.carousel[0] ? eur(data.carousel[0].price) : "…"} tot ${
    data?.carousel.at(-1) ? eur(data.carousel.at(-1)!.price) : "…"
  }: zo breed is het aanbod nieuwbouw aan de ${q.regionName}. Swipe door ${
    data?.carousel.length ?? 10
  } woningen en doe daarna de check: 8 korte vragen, en je ziet welke echt bij jou passen.

Prijzen zonder belastingen en aankoopkosten.`;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/pms-admin/meta" className="text-sm text-muted-foreground hover:underline">
            ← Meta-advertenties
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Campagne-preview: vragenlijst per regio</h1>
          <Link
            to="/pms-admin/meta/nakijken"
            search={{ slug }}
            className="mt-2 inline-block text-sm font-medium underline"
          >
            Alle advertenties per adset nakijken →
          </Link>
          <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
            Zo zien de advertenties eruit. De woningen komen live uit het aanbod (van goedkoop tot
            duur). Elke knop opent de echte vragenlijst met de UTM van dat platform: vul hem gerust
            in om een testlead te sturen. Niets hiervan staat online bij Meta of LinkedIn.
          </p>
        </div>
        <label className="text-sm">
          <span className="mr-2 text-muted-foreground">Regio</span>
          <select
            className="h-10 rounded-md border bg-background px-3"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          >
            {QUESTIONNAIRES.map((x) => (
              <option key={x.slug} value={x.slug}>
                {x.regionName}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isLoading || !data ? (
        <p className="text-sm text-muted-foreground">
          {isLoading ? "Woningen laden…" : "Kon het aanbod niet laden."}
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-8">
          <Mock label="Facebook · nieuwsoverzicht (video)">
            <FbPost q={q} text={textA} href={landing(q, "facebook", "video_feed")}>
              <CampaignVideo input={input!} ratio="4:5" />
            </FbPost>
          </Mock>

          <Mock label="Instagram · Reels (video)">
            <IgReel
              q={q}
              total={total}
              input={input!}
              href={landing(q, "instagram", "video_reel")}
            />
          </Mock>

          <Mock label="LinkedIn · gesponsorde post (video)" wide>
            <LiPost
              q={q}
              text={textA.replace("👉 ", "")}
              href={landing(q, "linkedin", "video_feed")}
            >
              <CampaignVideo input={input!} ratio="4:5" />
            </LiPost>
          </Mock>

          <Mock label={`Facebook · carrousel (${data.carousel.length} woningen)`}>
            <FbPost q={q} text={textCarousel} href={landing(q, "facebook", "carousel")} noLinkBar>
              <Carousel q={q} homes={data.carousel} href={landing(q, "facebook", "carousel")} />
            </FbPost>
          </Mock>
        </div>
      )}

      {input && data && data.variants.length > 0 && (
        <StyleVariants base={input} variants={data.variants} more={data.carousel} />
      )}

      {input && (
        <VideoTools
          input={input}
          slug={slug}
          onEdit={(id, patch) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...patch } }))}
        />
      )}
    </div>
  );
}

/**
 * The videos per ad set: one of the four social styles (screen text) × five sets of homes ×
 * feed or reel, so Bruno can see the 40 variants on his phone before they go to Meta.
 */
function StyleVariants({
  base,
  variants,
  more,
}: {
  base: VideoInput;
  variants: { key: string; label: string; homes: Listing[] }[];
  more: Listing[];
}) {
  const [style, setStyle] = useState<SocialStyle>("pioneer");
  const [vi, setVi] = useState(0);
  const [ratio, setRatio] = useState<"4:5" | "9:16">("4:5");
  const v = variants[Math.min(vi, variants.length - 1)]!;
  const input: VideoInput = useMemo(
    () => variantInput(base, v.homes, more, style, LAYOUTS[vi]?.key),
    [base, style, v, more, vi],
  );
  const pill = (on: boolean) =>
    `h-9 rounded-full border px-3 text-sm ${on ? "border-foreground bg-foreground text-background" : "bg-background"}`;
  return (
    <section className="space-y-4 rounded-lg border p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Video's per adset (sociale stijl)</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
          4 stijlen × 10 video's (elk in feed en reel) = 40 video's. De stijl bepaalt de
          schermtekst, de variant de woningen.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {SOCIAL_STYLES.map((s) => (
          <button key={s.key} className={pill(style === s.key)} onClick={() => setStyle(s.key)}>
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {SOCIAL_STYLES.find((s) => s.key === style)!.nl}
      </p>
      <div className="flex flex-wrap gap-2">
        {variants.map((x, i) => (
          <button key={x.key} className={pill(i === vi)} onClick={() => setVi(i)}>
            {i + 1}. {LAYOUTS[i]?.label}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {(["4:5", "9:16"] as const).map((r) => (
          <button key={r} className={pill(ratio === r)} onClick={() => setRatio(r)}>
            {r === "4:5" ? "Feed 4:5" : "Reel 9:16"}
          </button>
        ))}
      </div>
      <div className={ratio === "4:5" ? "max-w-[420px]" : "max-w-[320px]"}>
        <CampaignVideo key={`${style}-${v.key}-${ratio}`} input={input} ratio={ratio} />
      </div>
      <p className="text-xs text-muted-foreground">
        {v.homes.map((h) => `${townLabel(h.town)} ${eur(h.price)}`).join(" · ")}
      </p>
    </section>
  );
}

function VideoTools({
  input,
  slug,
  onEdit,
}: {
  input: VideoInput;
  slug: string;
  onEdit: (id: string, patch: { plus?: string; note?: string }) => void;
}) {
  const [busy, setBusy] = useState("");
  const [pct, setPct] = useState(0);
  const run = async (ratio: "4:5" | "9:16") => {
    setBusy(ratio);
    setPct(0);
    try {
      const { blob, ext } = await exportVideo(input, ratio, setPct);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `gold-estates-${slug}-${ratio === "9:16" ? "reel" : "feed"}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="max-w-[900px] space-y-4 rounded-lg border p-4">
      <div>
        <h2 className="text-lg font-semibold">Video aanpassen en downloaden</h2>
        <p className="text-sm text-muted-foreground">
          Pas per woning het pluspunt en het aandachtspunt aan; de video verandert meteen mee. Bij
          downloaden wordt de video 30 seconden opgenomen, met muziek. Laat dit tabblad zolang
          openstaan.
        </p>
      </div>
      <div className="grid gap-3">
        {input.cards.map((c) => (
          <div key={c.home.id} className="grid gap-2 sm:grid-cols-[180px_1fr_1fr] sm:items-center">
            <span className="text-sm font-medium">
              {c.tier}: {townLabel(c.home.town)}, {eur(c.home.price)}
            </span>
            <label className="text-sm">
              <span className="sr-only">Pluspunt</span>
              <input
                className="h-9 w-full rounded-md border bg-background px-2"
                value={c.plus}
                maxLength={44}
                onChange={(e) => onEdit(c.home.id, { plus: e.target.value })}
                aria-label={`Pluspunt ${townLabel(c.home.town)}`}
              />
            </label>
            <label className="text-sm">
              <span className="sr-only">Goed om te weten</span>
              <input
                className="h-9 w-full rounded-md border bg-background px-2"
                value={c.note}
                maxLength={48}
                onChange={(e) => onEdit(c.home.id, { note: e.target.value })}
                aria-label={`Goed om te weten ${townLabel(c.home.town)}`}
              />
            </label>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("4:5")}
          className="h-10 rounded-md bg-[#111214] px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          Download feedvideo (4:5)
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("9:16")}
          className="h-10 rounded-md border px-4 text-sm font-semibold disabled:opacity-50"
        >
          Download reel/story (9:16)
        </button>
        {busy && (
          <span className="text-sm text-muted-foreground" role="status">
            Opnemen… {Math.round(pct * 100)}%
          </span>
        )}
      </div>
    </section>
  );
}

function Mock({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <figure className={wide ? "w-full max-w-[552px]" : "w-full max-w-[390px]"}>
      <figcaption className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </figcaption>
      <div className="overflow-hidden rounded-[22px] border bg-white text-[#050505] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
        {children}
      </div>
    </figure>
  );
}

function Avatar({ size = 40 }: { size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-[#111214]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img src="/favicon.svg" alt="" style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}

function Expandable({ text, lines = 3 }: { text: string; lines?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-3 pb-2 text-[15px] leading-snug">
      <p
        className="whitespace-pre-line"
        style={
          open
            ? undefined
            : {
                display: "-webkit-box",
                WebkitLineClamp: lines,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }
        }
      >
        {text}
      </p>
      {!open && (
        <button
          type="button"
          className="font-semibold text-[#65676b]"
          onClick={() => setOpen(true)}
        >
          … Meer weergeven
        </button>
      )}
    </div>
  );
}

function FbPost({
  q,
  text,
  href,
  noLinkBar,
  children,
}: {
  q: Questionnaire;
  text: string;
  href: string;
  noLinkBar?: boolean;
  children: React.ReactNode;
}) {
  return (
    <article className="font-[system-ui,sans-serif]">
      <header className="flex items-center gap-2 p-3">
        <Avatar />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px] font-semibold">{PAGE_NAME}</p>
          <p className="flex items-center gap-1 text-[13px] text-[#65676b]">
            Gesponsord · <Globe2 className="h-3 w-3" />
          </p>
        </div>
        <MoreHorizontal className="h-5 w-5 text-[#65676b]" />
      </header>
      <Expandable text={text} />
      {children}
      {!noLinkBar && (
        <a
          href={href}
          target="_blank"
          rel="noopener"
          className="flex items-center gap-3 bg-[#f0f2f5] px-3 py-2.5 hover:bg-[#e4e6eb]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] uppercase text-[#65676b]">gold-estates.com</span>
            <span className="block truncate text-[16px] font-semibold">
              Welke nieuwbouw aan de {q.regionName} past bij jou?
            </span>
            <span className="block truncate text-[13px] text-[#65676b]">
              8 korte vragen · gratis en vrijblijvend
            </span>
          </span>
          <span className="flex-none rounded-md bg-[#e4e6eb] px-3 py-2 text-[14px] font-semibold">
            Meer informatie
          </span>
        </a>
      )}
      <footer className="flex items-center justify-between border-t px-3 py-2 text-[14px] text-[#65676b]">
        <span className="flex items-center gap-1">
          <ThumbsUp className="h-4 w-4" /> Vind ik leuk
        </span>
        <span>Reageren</span>
        <span>Delen</span>
      </footer>
    </article>
  );
}

function LiPost({
  q,
  text,
  href,
  children,
}: {
  q: Questionnaire;
  text: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <article className="font-[system-ui,sans-serif]">
      <header className="flex items-center gap-2 p-3">
        <Avatar size={48} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[14px] font-semibold">{PAGE_NAME}</p>
          <p className="text-[12px] text-[#666]">Vastgoed in Spanje en Dubai</p>
          <p className="text-[12px] text-[#666]">Gepromoot</p>
        </div>
        <MoreHorizontal className="h-5 w-5 text-[#666]" />
      </header>
      <Expandable text={text} lines={2} />
      {children}
      <a
        href={href}
        target="_blank"
        rel="noopener"
        className="flex items-center gap-3 border-b bg-[#eef3f8] px-3 py-3 hover:bg-[#e2ebf3]"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">
            Welke nieuwbouw aan de {q.regionName} past bij jou?
          </span>
          <span className="block text-[12px] text-[#666]">gold-estates.com</span>
        </span>
        <span className="flex-none rounded-full border border-[#0a66c2] px-4 py-1.5 text-[14px] font-semibold text-[#0a66c2]">
          Meer informatie
        </span>
      </a>
      <footer className="flex justify-around px-3 py-2 text-[13px] font-semibold text-[#666]">
        <span>Interessant</span>
        <span>Reageren</span>
        <span>Delen</span>
      </footer>
    </article>
  );
}

function IgReel({
  q,
  total,
  input,
  href,
}: {
  q: Questionnaire;
  total: number;
  input: VideoInput;
  href: string;
}) {
  return (
    <div className="relative bg-black font-[system-ui,sans-serif]">
      <CampaignVideo input={input} ratio="9:16" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pb-12 pt-16 text-white">
        <p className="flex items-center gap-2 text-[14px] font-semibold">
          <Avatar size={28} /> goldestatesspain · <span className="font-normal">Gesponsord</span>
        </p>
        <p className="mt-1 line-clamp-2 text-[13px]">
          {fmt(total)} nieuwbouwwoningen aan de {q.regionName}. Welke past bij jou? Doe de check: 8
          korte vragen.
        </p>
        <a
          href={href}
          target="_blank"
          rel="noopener"
          className="pointer-events-auto mt-3 flex items-center justify-between rounded-md bg-white/20 px-3 py-2.5 text-[14px] font-semibold backdrop-blur hover:bg-white/30"
        >
          Meer informatie <ChevronRight className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}

function Carousel({ q, homes, href }: { q: Questionnaire; homes: Listing[]; href: string }) {
  const box = useRef<HTMLDivElement | null>(null);
  const move = (dir: 1 | -1) => box.current?.scrollBy({ left: dir * 280, behavior: "smooth" });
  return (
    <div className="relative">
      <div
        ref={box}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-3 [scrollbar-width:none]"
      >
        {homes.map((h, n) => (
          <a
            key={h.id}
            href={href}
            target="_blank"
            rel="noopener"
            className="w-[270px] flex-none snap-start overflow-hidden rounded-lg border hover:border-[#b6a46e]"
          >
            <span className="relative block aspect-square bg-[#f0f2f5]">
              {h.img && (
                <img src={h.img} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
              <span className="absolute left-2 top-2 rounded-sm bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold">
                {n + 1}/{homes.length + 1}
              </span>
            </span>
            <span className="flex items-center gap-2 bg-[#f0f2f5] px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {h.town} · vanaf {eur(h.price)}
                </span>
                <span className="block truncate text-[13px] text-[#65676b]">{h.title}</span>
              </span>
              <span className="flex-none rounded-md bg-[#e4e6eb] px-2.5 py-1.5 text-[13px] font-semibold">
                Meer info
              </span>
            </span>
          </a>
        ))}
        <a
          href={href}
          target="_blank"
          rel="noopener"
          className="grid w-[270px] flex-none snap-start place-items-center overflow-hidden rounded-lg border bg-[#111214] p-6 text-center text-white"
        >
          <span>
            <span className="block text-[22px] font-light leading-tight">
              Welke past bij jou?
              <br />
              <strong className="font-semibold text-[#cbbb88]">9 korte vragen</strong>
            </span>
            <span className="mt-4 inline-block bg-[#b6a46e] px-4 py-2 text-[12px] font-bold uppercase tracking-wider text-[#111214]">
              Doe de vragenlijst
            </span>
            <span className="mt-3 block text-[12px] opacity-75">{q.regionName}</span>
          </span>
        </a>
      </div>
      <button
        type="button"
        aria-label="Vorige woning"
        onClick={() => move(-1)}
        className="absolute left-1 top-[40%] grid h-9 w-9 place-items-center rounded-full bg-white shadow"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Volgende woning"
        onClick={() => move(1)}
        className="absolute right-1 top-[40%] grid h-9 w-9 place-items-center rounded-full bg-white shadow"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
