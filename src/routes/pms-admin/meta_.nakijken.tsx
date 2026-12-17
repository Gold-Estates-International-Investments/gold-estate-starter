import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Globe2 } from "lucide-react";
import { useMemo, useState } from "react";
import { QUESTIONNAIRES } from "@/data/questionnaires";
import { FollowupPreview } from "@/components/pms/followup-preview";
import { CTAS, PRICE_NOTE, adSetName, campaignAds } from "@/data/campaign-ads";
import {
  CampaignVideo,
  SOCIAL_STYLES,
  townLabel,
  variantInput,
  type SocialStyle,
} from "@/components/pms/campaign-video";
import { LAYOUTS } from "@/components/pms/campaign-video-layouts";
import { getCampaignPreview } from "@/lib/questionnaire.functions";

export const Route = createFileRoute("/pms-admin/meta_/nakijken")({
  validateSearch: (s: Record<string, unknown>) => ({
    slug: typeof s["slug"] === "string" ? s["slug"] : "costa-blanca-noord",
  }),
  component: ReviewPage,
});

/**
 * PMS → Meta-advertenties → Nakijken: everything that will go to Meta for one questionnaire
 * campaign, per ad set (social style): the 10 videos, 5 texts, 5 headlines, 5 descriptions and
 * 5 buttons. Bruno approves here, not in Ads Manager; nothing on this page publishes anything.
 */
const SITE = "https://gold-estates.com";

const eur = (n: number) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);

function ReviewPage() {
  const { slug } = Route.useSearch();
  const q = QUESTIONNAIRES.find((x) => x.slug === slug) ?? QUESTIONNAIRES[0]!;
  const ads = campaignAds(q.slug);
  const load = useServerFn(getCampaignPreview);
  const { data, isLoading } = useQuery({
    queryKey: ["campaign-preview", q.slug],
    queryFn: () => load({ data: { slug: q.slug } }),
    staleTime: 5 * 60_000,
  });
  const [style, setStyle] = useState<SocialStyle>("pioneer");
  const [vi, setVi] = useState(0);
  const [ratio, setRatio] = useState<"4:5" | "9:16">("4:5");
  // #mails opens the follow-up mails (Bruno, 17 Dec) on this same review page.
  const [view, setView] = useState<"ads" | "mails">(() =>
    typeof window !== "undefined" && window.location.hash === "#mails" ? "mails" : "ads",
  );
  const switchView = (v: "ads" | "mails") => {
    setView(v);
    history.replaceState(
      null,
      "",
      v === "mails" ? "#mails" : window.location.pathname + window.location.search,
    );
  };

  const base = useMemo(
    () =>
      data
        ? {
            region: q.regionName,
            total: data.total,
            places: data.places,
            date: ads?.asOf ?? "",
          }
        : null,
    [data, q.regionName, ads?.asOf],
  );
  const variants = data?.variants ?? [];
  const v = variants[Math.min(vi, Math.max(0, variants.length - 1))];
  const input = useMemo(
    () =>
      base && v && data
        ? variantInput(base, v.homes, data.carousel, style, LAYOUTS[vi]?.key)
        : null,
    [base, v, data, style, vi],
  );
  const copy = ads?.styles[style];
  const meta = SOCIAL_STYLES.find((s) => s.key === style)!;
  const link = `${SITE}/nl-be/vragenlijst/${q.slug}?utm_source=facebook&utm_medium=paid_social&utm_campaign=vragenlijst_${q.formKey.replace("vragenlijst-", "")}&utm_content=${style}`;
  const pill = (on: boolean) =>
    `h-10 shrink-0 rounded-full border px-4 text-sm ${on ? "border-foreground bg-foreground text-background" : "bg-background"}`;

  if (!ads) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Voor {q.regionName} staan nog geen advertenties klaar.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[760px] space-y-6 p-4 pb-24 sm:p-6">
      <header className="space-y-2">
        <Link
          to="/pms-admin/meta/campagnes"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Campagne-preview
        </Link>
        <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
          Ter goedkeuring · nog niet live
        </p>
        <h1 className="text-2xl font-semibold leading-tight">Meta-campagne {q.regionName}</h1>
        <p className="text-sm text-muted-foreground">{ads.campaign}</p>
        <div className="flex gap-2 pt-2">
          <button className={pill(view === "ads")} onClick={() => switchView("ads")}>
            Advertenties
          </button>
          <button className={pill(view === "mails")} onClick={() => switchView("mails")}>
            Opvolgmails
          </button>
        </div>
      </header>

      {view === "mails" ? (
        <FollowupPreview slug={q.slug} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border p-4 text-sm">
            <dt className="text-muted-foreground">Budget</dt>
            <dd>€ {ads.budgetPerDay} per dag, verdeeld over 4 adsets</dd>
            <dt className="text-muted-foreground">Doelgroep</dt>
            <dd>{ads.countries.join(" en ")}, breed, 18 tot 65+</dd>
            <dt className="text-muted-foreground">Categorie</dt>
            <dd>Huisvesting (verplicht voor vastgoed)</dd>
            <dt className="text-muted-foreground">Doel</dt>
            <dd>Leads via de vragenlijst op de site</dd>
            <dt className="text-muted-foreground">Per adset</dt>
            <dd>10 video's, 5 teksten, 5 koppen, 5 beschrijvingen, 5 knoppen</dd>
          </dl>

          <nav className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-background/95 px-4 py-2 backdrop-blur">
            {SOCIAL_STYLES.map((s) => (
              <button key={s.key} className={pill(style === s.key)} onClick={() => setStyle(s.key)}>
                {s.label}
              </button>
            ))}
          </nav>

          <section className="space-y-1">
            <h2 className="text-xl font-semibold">{adSetName(style, q.regionName, ads.asOf)}</h2>
            <p className="text-sm text-muted-foreground">{meta.nl}</p>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold">10 video's</h3>
            {isLoading || !input || !v ? (
              <p className="text-sm text-muted-foreground">
                {isLoading ? "Woningen laden…" : "Kon het aanbod niet laden."}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {variants.map((x, i) => (
                    <button
                      key={x.key}
                      onClick={() => setVi(i)}
                      className={`rounded-md border p-2 text-left text-sm ${i === vi ? "border-foreground ring-1 ring-foreground" : ""}`}
                    >
                      <span className="text-muted-foreground">{i + 1}.</span>{" "}
                      <span className="font-medium">{LAYOUTS[i]?.label}</span>
                      <span className="block text-xs text-muted-foreground">{x.label}</span>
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
                  Video {vi + 1}:{" "}
                  {v.homes.map((h) => `${townLabel(h.town)} ${eur(h.price)}`).join(" · ")}. Elke
                  video bestaat in feed- en reelformaat; Meta kiest per plaatsing.
                </p>
              </>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold">5 teksten</h3>
            {copy!.texts.map((t, i) => (
              <article key={i} className="rounded-lg border p-4">
                <p className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">
                  Tekst {i + 1} · Gold Estates | International Investments · Gesponsord ·{" "}
                  <Globe2 className="h-3 w-3" />
                </p>
                <p className="whitespace-pre-line text-[15px] leading-relaxed">
                  {t}
                  {"\n\n"}
                  {PRICE_NOTE}
                </p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <h3 className="mb-2 font-semibold">5 koppen</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {copy!.headlines.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ol>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="mb-2 font-semibold">5 beschrijvingen</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {copy!.descriptions.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ol>
            </div>
          </section>

          <section className="rounded-lg border p-4">
            <h3 className="mb-3 font-semibold">5 knoppen</h3>
            <div className="flex flex-wrap gap-2">
              {CTAS.map((c) => (
                <span key={c.type} className="rounded-md bg-muted px-3 py-2 text-sm font-medium">
                  {c.nl}
                </span>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Alle knoppen openen de vragenlijst met de stijl in de link, zodat de lead in GHL de
              tag stijl-{style} krijgt.{" "}
              <a href={link} target="_blank" rel="noreferrer" className="underline">
                Open de vragenlijst zoals de advertentie
              </a>
            </p>
          </section>

          <p className="text-sm text-muted-foreground">
            Akkoord? Zeg het in de chat. Pas dan zet Claude de campagne live in Meta.
          </p>
        </>
      )}
    </div>
  );
}
