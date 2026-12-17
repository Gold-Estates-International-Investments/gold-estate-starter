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
import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/data/gold-estates";
import { QUESTIONNAIRES, type Questionnaire } from "@/data/questionnaires";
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

const TIERS = ["Instap", "Middenklasse", "Hogere klasse", "Top van de kust"];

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
  const textA = `Aan de ${q.regionName} hebben we nu ${fmt(total)} nieuwbouwwoningen in ons aanbod, van instapappartementen tot villa's met zeezicht.

Welke past bij jou? Beantwoord 9 korte vragen en je ziet meteen hoeveel woningen er overblijven. Een vaste adviseur stuurt je daarna de selectie, met prijzen, plannen en per project één eerlijk aandachtspunt.

Wij bouwen zelf (Blue Line Residence, Gran Mirador, Pure Sea), dus we weten wat er achter de muren zit.

👉 Doe de vragenlijst`;
  const textCarousel = `Van ${data?.carousel[0] ? eur(data.carousel[0].price) : "…"} tot ${
    data?.carousel.at(-1) ? eur(data.carousel.at(-1)!.price) : "…"
  }: zo breed is het aanbod nieuwbouw aan de ${q.regionName}. Swipe door ${
    data?.carousel.length ?? 10
  } woningen en beantwoord daarna 9 korte vragen. Dan zie je welke echt bij jou passen.

Prijzen zonder belastingen en aankoopkosten.`;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/pms-admin/meta" className="text-sm text-muted-foreground hover:underline">
            ← Meta-advertenties
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Campagne-preview: vragenlijst per regio</h1>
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
              <AdVideo
                q={q}
                total={total}
                homes={data.video}
                ratio="4 / 5"
                href={landing(q, "facebook", "video_feed")}
              />
            </FbPost>
          </Mock>

          <Mock label="Instagram · Reels (video)">
            <IgReel
              q={q}
              total={total}
              homes={data.video}
              href={landing(q, "instagram", "video_reel")}
            />
          </Mock>

          <Mock label="LinkedIn · gesponsorde post (video)" wide>
            <LiPost
              q={q}
              text={textA.replace("👉 ", "")}
              href={landing(q, "linkedin", "video_feed")}
            >
              <AdVideo
                q={q}
                total={total}
                homes={data.video}
                ratio="1 / 1"
                href={landing(q, "linkedin", "video_feed")}
              />
            </LiPost>
          </Mock>

          <Mock label={`Facebook · carrousel (${data.carousel.length} woningen)`}>
            <FbPost q={q} text={textCarousel} href={landing(q, "facebook", "carousel")} noLinkBar>
              <Carousel q={q} homes={data.carousel} href={landing(q, "facebook", "carousel")} />
            </FbPost>
          </Mock>
        </div>
      )}

      <section className="max-w-[80ch] rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed">
        <h2 className="font-semibold">Over de video</h2>
        <p className="mt-1 text-muted-foreground">
          In de echte video staat een adviseur op locatie en overloopt de vier woningen: vanafprijs,
          één pluspunt en één aandachtspunt per woning, zoals in het voorbeeld. Hier tonen we de
          foto's en de tekst op het scherm. Na de opname vervangen we de beelden; de tekst en de
          link blijven.
        </p>
      </section>
    </div>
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
              Jouw selectie aan de {q.regionName}
            </span>
            <span className="block truncate text-[13px] text-[#65676b]">
              9 vragen · gratis selectie met prijzen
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
  homes,
  href,
}: {
  q: Questionnaire;
  total: number;
  homes: Listing[];
  href: string;
}) {
  return (
    <div className="relative bg-black font-[system-ui,sans-serif]">
      <AdVideo q={q} total={total} homes={homes} ratio="9 / 16" href={href} reel />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-16 text-white">
        <p className="flex items-center gap-2 text-[14px] font-semibold">
          <Avatar size={28} /> goldestatesspain · <span className="font-normal">Gesponsord</span>
        </p>
        <p className="mt-1 line-clamp-2 text-[13px]">
          {fmt(total)} nieuwbouwwoningen aan de {q.regionName}. Welke past bij jou? 9 vragen, jouw
          selectie.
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

/**
 * The "video": an intro, the four homes (budget to top) with price and tier, and an end card.
 * Plays by itself unless the viewer asked for reduced motion; pause and step by hand.
 */
function AdVideo({
  q,
  total,
  homes,
  ratio,
  href,
  reel,
}: {
  q: Questionnaire;
  total: number;
  homes: Listing[];
  ratio: string;
  href: string;
  reel?: boolean;
}) {
  const slides = homes.length + 2;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) setPlaying(false);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % slides), 3200);
    return () => window.clearInterval(id);
  }, [playing, slides]);
  const home = i > 0 && i <= homes.length ? homes[i - 1] : undefined;
  const bg = home?.img ?? homes[homes.length - 1]?.img ?? homes[0]?.img;

  return (
    <div
      className="relative w-full overflow-hidden bg-[#111214] text-white"
      style={{ aspectRatio: ratio }}
    >
      {bg && (
        <img
          key={`${i}-${bg}`}
          src={bg}
          alt=""
          className="absolute inset-0 h-full w-full object-cover motion-safe:animate-[kenburns_3.4s_ease-out_both]"
          style={{ opacity: home ? 1 : 0.45 }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/55" />
      <div className={`absolute inset-x-0 ${reel ? "top-16" : "top-5"} px-5`}>
        {i === 0 && (
          <p className="text-[clamp(22px,6vw,30px)] font-light leading-tight">
            <strong className="font-semibold text-[#cbbb88]">{fmt(total)}</strong> nieuwbouwwoningen
            aan de {q.regionName}.
            <br />
            Welke past bij jou?
          </p>
        )}
        {home && (
          <div>
            <span className="rounded-sm bg-[#cbbb88] px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-[#111214]">
              {TIERS[i - 1]}
            </span>
            <p className="mt-2 text-[clamp(20px,5.5vw,28px)] font-semibold leading-tight">
              {home.town}
            </p>
            <p className="text-[clamp(18px,5vw,24px)] font-light">vanaf {eur(home.price)}</p>
            <p className="mt-1 text-[14px] opacity-90">
              {[home.beds ? `${home.beds} slaapkamers` : "", home.m2 ? `${home.m2} m²` : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        )}
        {i === slides - 1 && (
          <div>
            <p className="text-[clamp(22px,6vw,30px)] font-light leading-tight">
              9 korte vragen.
              <br />
              <strong className="font-semibold text-[#cbbb88]">Jouw selectie.</strong>
            </p>
            <a
              href={href}
              target="_blank"
              rel="noopener"
              className="mt-4 inline-block bg-[#b6a46e] px-4 py-2.5 text-[13px] font-bold uppercase tracking-wider text-[#111214]"
            >
              Doe de vragenlijst
            </a>
          </div>
        )}
      </div>
      {!reel && (
        <p className="absolute bottom-3 left-5 text-[11px] opacity-80">
          Prijzen zonder belastingen en kosten
        </p>
      )}
      <div className={`absolute right-3 flex gap-1 ${reel ? "top-4" : "bottom-2"}`}>
        <button
          type="button"
          aria-label="Vorige beeld"
          className="grid h-9 w-9 place-items-center rounded-full bg-black/40 hover:bg-black/60"
          onClick={() => setI((n) => (n - 1 + slides) % slides)}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={playing ? "Pauzeren" : "Afspelen"}
          className="grid h-9 w-9 place-items-center rounded-full bg-black/40 hover:bg-black/60"
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          aria-label="Volgende beeld"
          className="grid h-9 w-9 place-items-center rounded-full bg-black/40 hover:bg-black/60"
          onClick={() => setI((n) => (n + 1) % slides)}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div
        className={`absolute inset-x-3 flex gap-1 ${reel ? "top-2" : "top-1.5"}`}
        aria-hidden="true"
      >
        {Array.from({ length: slides }, (_, n) => (
          <span
            key={n}
            className={`h-[3px] flex-1 rounded-full ${n <= i ? "bg-white" : "bg-white/35"}`}
          />
        ))}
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
