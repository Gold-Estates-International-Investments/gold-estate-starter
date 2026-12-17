import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  getTeamApplication,
  saveTeamApplication,
  searchTeamAddress,
  submitTeamApplication,
} from "@/lib/team-application.functions";
import { privacyPath } from "@/i18n";
import { FIELD_STEP, stepErrors } from "@/lib/team-application-rules";
import type { AddressHit, Draft, PageState } from "@/lib/pms/team-applications.server";

/**
 * /aanmelden/<token> — personal application page for a new team member (db/pms/106).
 * The link comes from Claude (XMS Messenger tool teamlid_uitnodigen), is valid 7 days and is
 * the only key. Every change is saved on the server while typing, so the candidate can close
 * the page and continue later on any device. Not indexed (noindex + robots.txt).
 */
export const Route = createFileRoute("/aanmelden/$token")({
  // /aanmelden/voorbeeld: preview of the thank-you page for the team, no database, no data.
  loader: async ({ params }): Promise<PageState | { state: "preview" }> =>
    params.token === "voorbeeld"
      ? { state: "preview" }
      : getTeamApplication({ data: { token: params.token } }),
  head: () => ({
    meta: [
      { title: "Aanmelding nieuw teamlid | Gold Estates | International Investments" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Aanmelding nieuw teamlid" },
      {
        property: "og:description",
        content:
          "Persoonlijke link om je aan te melden bij Gold Estates | International Investments.",
      },
    ],
  }),
  component: ApplicationPage,
});

const LANGUAGES: Array<[Draft["nativeLanguage"], string]> = [
  ["Dutch", "Nederlands"],
  ["French", "Frans"],
  ["English", "Engels"],
  ["Spanish", "Spaans"],
  ["German", "Duits"],
  ["Polish", "Pools"],
];
const ROLES = [
  "Sales Spanje",
  "Sales Dubai",
  "Regiospecialist Spanje",
  "Back-office / administratie",
  "Marketing / content",
  "Andere",
];
const REGIONS = [
  "Costa Blanca",
  "Costa del Sol",
  "Costa Cálida",
  "Tenerife",
  "Dubai",
  "België / Nederland",
];
const COMPANY_FORMS = [
  "Eenmanszaak",
  "BV",
  "NV",
  "CV",
  "VOF",
  "CommV",
  "Maatschap",
  "Coöperatie",
  "Autónomo",
  "SL",
  "SA",
  "SLNE",
  "S. Com.",
  "S. C.",
  "Cooperativa",
  "Andere vorm van vennootschap",
] as const;

const STEPS = ["Over jou", "Adres", "Werk", "Statuut", "Versturen"] as const;

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#f6f4ef] px-4 py-10 md:py-16">
      <div className="mx-auto max-w-xl">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Gold Estates | International Investments
        </p>
        {children}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Welcome video with sound. Browsers only allow sound after a tap. The tap on "Versturen"
// counts: primeWelcomeVideo() runs inside that tap and unlocks this one <video> element
// (iOS Safari unlocks per element), which the thank-you page then shows and plays with
// sound. Without that tap (page reopened later) it starts muted with a big sound button,
// and the first tap anywhere on the page turns the sound on.

const VIDEO_SRC = "/welkom/welkom-team.mp4";
const VIDEO_POSTER = "/welkom/welkom-team-poster.jpg";
let welcomeVideo: HTMLVideoElement | null = null;
let welcomePrimed = false;

function videoElement(): HTMLVideoElement {
  if (!welcomeVideo) {
    const v = document.createElement("video");
    v.src = VIDEO_SRC;
    v.poster = VIDEO_POSTER;
    v.playsInline = true;
    v.preload = "auto";
    v.controls = true;
    v.className = "block w-full bg-[#141b28]";
    welcomeVideo = v;
  }
  return welcomeVideo;
}

/** Call synchronously in the click handler of "Versturen". */
function primeWelcomeVideo() {
  try {
    const v = videoElement();
    v.muted = false;
    const p = v.play();
    welcomePrimed = true;
    p?.then(() => {
      if (!v.isConnected) {
        v.pause();
        v.currentTime = 0;
      }
    }).catch(() => {
      welcomePrimed = false;
    });
  } catch {
    welcomePrimed = false;
  }
}

function WelcomeVideo() {
  const box = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const v = videoElement();
    box.current?.prepend(v);
    v.currentTime = 0;
    const start = (withSound: boolean) => {
      v.muted = !withSound;
      setMuted(!withSound);
      return v.play();
    };
    start(welcomePrimed).catch(() => start(false).catch(() => setMuted(true)));
    const unmute = () => {
      if (!v.muted) return;
      v.muted = false;
      setMuted(false);
      v.currentTime = 0;
      void v.play().catch(() => undefined);
    };
    const onVolume = () => setMuted(v.muted);
    v.addEventListener("volumechange", onVolume);
    document.addEventListener("pointerdown", unmute, { once: true });
    return () => {
      v.removeEventListener("volumechange", onVolume);
      document.removeEventListener("pointerdown", unmute);
      v.pause();
      v.remove();
    };
  }, []);

  return (
    <div ref={box} className="relative mt-6">
      {muted && (
        <button
          type="button"
          onClick={() => {
            const v = videoElement();
            v.muted = false;
            v.currentTime = 0;
            void v.play();
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[#b08d4a] px-6 py-3 text-base font-medium text-white shadow-lg"
        >
          🔊 Tik voor geluid
        </button>
      )}
    </div>
  );
}

/** Preview: one tap on the fake "Versturen" button, then the thank-you page as a candidate sees it. */
function Preview() {
  const [shown, setShown] = useState(false);
  if (shown) return <ThankYou firstName="Bruno" />;
  return (
    <Shell>
      <h1 className="mt-3 text-3xl font-light tracking-[-0.02em] md:text-4xl">
        Voorbeeld bedankpagina
      </h1>
      <p className="mt-4 leading-relaxed text-muted-foreground">
        Zo ziet een kandidaat de pagina na het versturen. Er wordt niets verstuurd of bewaard.
      </p>
      <Button
        type="button"
        className="mt-6"
        onClick={() => {
          primeWelcomeVideo();
          setShown(true);
        }}
      >
        Versturen (voorbeeld)
      </Button>
    </Shell>
  );
}

function ThankYou({ firstName }: { firstName: string }) {
  // The form is long: without this the page opens where the "Versturen" button was.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <Shell>
      <h1 className="mt-3 text-3xl font-light tracking-[-0.02em] md:text-4xl">
        {firstName ? `Bedankt, ${firstName}!` : "Bedankt!"}
      </h1>
      <p className="mt-4 leading-relaxed text-muted-foreground">
        Je aanmelding is goed ontvangen. Fijn dat je deel wil uitmaken van ons team.
      </p>
      <WelcomeVideo />
      <section className="mt-6 bg-white p-5 md:p-7">
        <div className="flex items-center gap-4">
          <img
            src="/team/bruno-de-troch.jpg"
            alt="Bruno De Troch"
            width={64}
            height={64}
            className="h-16 w-16 rounded-full object-cover"
          />
          <div>
            <p className="font-medium">Bruno De Troch</p>
            <p className="text-sm text-muted-foreground">Oprichter</p>
          </div>
        </div>
        <p className="mt-4 leading-relaxed">
          {firstName ? `Dag ${firstName}, ` : ""}we zijn blij met je interesse. Bij Gold Estates |
          International Investments begeleiden we Belgische en Nederlandse kopers naar hun woning in
          Spanje of Dubai, van het eerste gesprek tot de sleutel. Daar heb je een sterk team voor
          nodig, en daar hoor jij straks bij.
        </p>
        <p className="mt-3 leading-relaxed">We don&apos;t sell houses, we change lives.</p>
      </section>
      <section className="mt-6 bg-white p-5 md:p-7">
        <h2 className="text-xl font-light">Zo gaat het verder</h2>
        <ol className="mt-4 space-y-4">
          {[
            ["We bekijken je aanmelding", "Je hoort van ons, meestal binnen 1 werkdag."],
            [
              "Je krijgt je logins",
              "Na goedkeuring sturen we je werkmail, je CRM-account en je e-mailhandtekening naar je privé e-mailadres.",
            ],
            ["Je start de salesopleiding", "Stap voor stap, in je eigen tempo."],
          ].map(([h, b], i) => (
            <li key={h} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#b08d4a] text-sm text-[#b08d4a]">
                {i + 1}
              </span>
              <div>
                <p className="font-medium">{h}</p>
                <p className="text-sm text-muted-foreground">{b}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p className="mt-6 text-sm text-muted-foreground">
        Vragen? Stuur gerust een bericht naar wie je deze link bezorgde.
      </p>
    </Shell>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Shell>
      <h1 className="mt-3 text-3xl font-light tracking-[-0.02em] md:text-4xl">{title}</h1>
      <p className="mt-4 leading-relaxed text-muted-foreground">{body}</p>
    </Shell>
  );
}

function ApplicationPage() {
  const loaded = Route.useLoaderData() as PageState | { state: "preview" };
  if (loaded.state === "preview") return <Preview />;
  const state = loaded;
  if (state.state === "invalid")
    return (
      <Message
        title="Deze link werkt niet"
        body="Controleer of je de volledige link hebt geopend, of vraag je contactpersoon bij Gold Estates om een nieuwe."
      />
    );
  if (state.state === "expired")
    return (
      <Message
        title="Deze link is verlopen"
        body="Een aanmeldlink is 7 dagen geldig. Vraag je contactpersoon bij Gold Estates om een nieuwe link; wat je al invulde, vul je dan opnieuw in."
      />
    );
  if (state.state === "submitted") return <ThankYou firstName={state.firstName} />;
  return <ApplicationForm state={state} />;
}

type Errors = Record<string, string>;
type SaveState = "idle" | "saving" | "saved" | "error";

function ApplicationForm({ state }: { state: Extract<PageState, { state: "open" }> }) {
  const { token } = Route.useParams();
  const [draft, setDraft] = useState<Draft>(() => ({
    ...state.draft,
    firstName: state.draft.firstName || state.nameHint,
  }));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [consent, setConsent] = useState(false);
  const [save, setSave] = useState<SaveState>("idle");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pending = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave("saving");
    try {
      await saveTeamApplication({ data: { token, draft: next } });
      setSave("saved");
    } catch {
      pending.current = pending.current ?? next;
      setSave("error");
    }
  }, [token]);

  // Save shortly after typing stops, and when the page is hidden or closed.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => {
      const next = { ...d, [key]: value };
      pending.current = next;
      return next;
    });
    setErrors((e) => {
      if (!e[key as string]) return e;
      const { [key as string]: _, ...rest } = e;
      return rest;
    });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }

  /** Fills one address block at once (search hit or "privéadres overnemen"); stays editable. */
  function setAddress(
    which: "home" | "company",
    v: { street: string; postalCode: string; city: string; province: string; country: string },
  ) {
    const keys =
      which === "home"
        ? (["street", "postalCode", "city", "province", "country"] as const)
        : ([
            "companyStreet",
            "companyPostalCode",
            "companyCity",
            "companyProvince",
            "companyCountry",
          ] as const);
    setDraft((d) => {
      const next = {
        ...d,
        [keys[0]]: v.street,
        [keys[1]]: v.postalCode,
        [keys[2]]: v.city,
        [keys[3]]: v.province,
        [keys[4]]: v.country,
      };
      pending.current = next;
      return next;
    });
    setErrors((e) => {
      const rest = { ...e };
      for (const k of keys) delete rest[k];
      return rest;
    });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }

  function copyHomeAddress() {
    setAddress("company", {
      street: draft.street,
      postalCode: draft.postalCode,
      city: draft.city,
      province: draft.province,
      country: draft.country,
    });
  }

  function toggle(key: "otherLanguages" | "regions", value: string) {
    const list = draft[key] as string[];
    set(
      key,
      (list.includes(value)
        ? list.filter((v) => v !== value)
        : [...list, value]) as Draft[typeof key],
    );
  }

  async function go(to: number) {
    // Forward only when the current step is complete; back is always allowed.
    if (to > step) {
      const errs = stepErrors(draft, step);
      if (Object.keys(errs).length) {
        setErrors(errs);
        const first = document.getElementById(`f-${Object.keys(errs)[0]}`);
        first?.scrollIntoView({ behavior: "smooth", block: "center" });
        first?.focus({ preventScroll: true });
        return;
      }
    }
    await flush();
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit() {
    setBusy(true);
    await flush();
    try {
      const res = await submitTeamApplication({ data: { token, draft, consent } });
      if (res.ok) {
        setDone(true);
        return;
      }
      setErrors(res.errors);
      const first = Object.keys(res.errors)[0] ?? "";
      const where = FIELD_STEP[first];
      if (where !== undefined && where !== step) setStep(where);
    } catch {
      setErrors({
        form: "Versturen lukte niet. Probeer het over een minuut opnieuw; je gegevens zijn bewaard.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (done) return <ThankYou firstName={draft.firstName} />;

  const field = (
    key: keyof Draft,
    label: string,
    props: Partial<Parameters<typeof Input>[0]> = {},
    hint?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${key}`}>{label}</Label>
      <Input
        id={`f-${key}`}
        value={String(draft[key] ?? "")}
        onChange={(e) => set(key, e.target.value as never)}
        aria-invalid={Boolean(errors[key])}
        {...props}
      />
      {hint && !errors[key] && <p className="text-xs text-muted-foreground">{hint}</p>}
      {errors[key] && <p className="text-sm text-destructive">{errors[key]}</p>}
    </div>
  );

  const chips = (key: "otherLanguages" | "regions", options: Array<[string, string]>) => (
    <div className="flex flex-wrap gap-2">
      {options.map(([value, label]) => {
        const on = (draft[key] as string[]).includes(value);
        return (
          <button
            key={value}
            type="button"
            onClick={() => toggle(key, value)}
            aria-pressed={on}
            className={`border px-3 py-1.5 text-sm transition-colors ${on ? "border-[#1d1d1b] bg-[#1d1d1b] text-white" : "border-[#d9d3c6] bg-white hover:border-[#1d1d1b]"}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const select = (key: keyof Draft, label: string, options: Array<[string, string]>) => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${key}`}>{label}</Label>
      <select
        id={`f-${key}`}
        value={String(draft[key] ?? "")}
        onChange={(e) => set(key, e.target.value as never)}
        className="h-10 w-full border border-input bg-white px-3 text-base md:text-sm"
      >
        <option value="">Kies…</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {errors[key] && <p className="text-sm text-destructive">{errors[key]}</p>}
    </div>
  );

  const until = new Date(state.expiresAt).toLocaleDateString("nl-BE", {
    day: "numeric",
    month: "long",
  });

  return (
    <Shell>
      <h1 className="mt-3 text-3xl font-light tracking-[-0.02em] md:text-4xl">
        {state.nameHint ? `Welkom, ${state.nameHint}` : "Welkom bij het team"}
      </h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        Vul je gegevens in, zodat we je werkmail, je CRM-account en je e-mailhandtekening kunnen
        klaarzetten. Alles wordt bewaard terwijl je typt: je kan stoppen en later verder gaan met
        dezelfde link (geldig tot {until}).
      </p>

      <ol className="mt-8 flex gap-1" aria-label="Stappen">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1">
            <button
              type="button"
              onClick={() => void go(i)}
              className="w-full text-left"
              aria-current={i === step ? "step" : undefined}
            >
              <span className={`block h-1 ${i <= step ? "bg-[#b08d4a]" : "bg-[#e3ddd0]"}`} />
              <span
                className={`mt-2 hidden text-xs sm:block ${i === step ? "text-foreground" : "text-muted-foreground"}`}
              >
                {label}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <section className="mt-6 space-y-5 bg-white p-5 md:p-7">
        <h2 className="text-xl font-light">{STEPS[step]}</h2>

        {step === 0 && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              {field("firstName", "Voornaam", { autoComplete: "given-name" })}
              {field("lastName", "Achternaam", { autoComplete: "family-name" })}
            </div>
            {field(
              "email",
              "Privé e-mailadres",
              { type: "email", autoComplete: "email", inputMode: "email" },
              "Hier sturen we je logins naartoe.",
            )}
            {field(
              "phone",
              "Gsm-nummer",
              { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: "+32 …" },
              "Met landcode. Komt ook in je e-mailhandtekening.",
            )}
            {field("nationality", "Nationaliteit")}
            {select("nativeLanguage", "Moedertaal", LANGUAGES as Array<[string, string]>)}
            <div className="space-y-1.5">
              <Label>Andere talen die je goed spreekt (optioneel)</Label>
              {chips(
                "otherLanguages",
                LANGUAGES.filter(([v]) => v !== draft.nativeLanguage) as Array<[string, string]>,
              )}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <AddressSearch token={token} onPick={(hit) => setAddress("home", hit)} />
            {field("street", "Straat en nummer", { autoComplete: "street-address" })}
            <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
              {field("postalCode", "Postcode", { autoComplete: "postal-code" })}
              {field("city", "Woonplaats", { autoComplete: "address-level2" })}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {field("province", "Provincie", { autoComplete: "address-level1" })}
              {field("country", "Land", { autoComplete: "country-name" })}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            {select(
              "desiredRole",
              "Voor welke functie kom je?",
              ROLES.map((r) => [r, r]),
            )}
            <div className="space-y-1.5">
              <Label>Voor welke regio's?</Label>
              {chips(
                "regions",
                REGIONS.map((r) => [r, r]),
              )}
              {errors["regions"] && <p className="text-sm text-destructive">{errors["regions"]}</p>}
            </div>
            {field("currentJob", "Huidige of laatste functie")}
            <div className="space-y-1.5">
              <Label htmlFor="f-experience">Ervaring in vastgoed of verkoop (kort)</Label>
              <Textarea
                id="f-experience"
                rows={4}
                value={draft.experience}
                onChange={(e) => set("experience", e.target.value)}
              />
            </div>
            {field("linkedin", "LinkedIn-profiel (link)", { inputMode: "url" })}
            <div className="grid gap-5 sm:grid-cols-2">
              {field("instagram", "Instagram (link of @naam)")}
              {field("facebook", "Facebook (link)")}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="space-y-2">
              <Label>Hoe zou je met ons werken?</Label>
              {(
                [
                  ["zelfstandige", "Als zelfstandige (eenmanszaak / autónomo)"],
                  ["vennootschap", "Via mijn eigen vennootschap"],
                  ["nog-niet", "Ik ben (nog) niet zelfstandig"],
                ] as const
              ).map(([v, l]) => (
                <label
                  key={v}
                  className="flex cursor-pointer items-center gap-3 border border-[#e3ddd0] px-3 py-2.5 text-sm has-[:checked]:border-[#1d1d1b]"
                >
                  <input
                    type="radio"
                    name="worksVia"
                    checked={draft.worksVia === v}
                    onChange={() => set("worksVia", v)}
                  />
                  {l}
                </label>
              ))}
              {errors["worksVia"] && (
                <p className="text-sm text-destructive">{errors["worksVia"]}</p>
              )}
            </div>
            {draft.worksVia === "vennootschap" && (
              <>
                {field("companyName", "Naam van de vennootschap")}
                {select(
                  "companyForm",
                  "Rechtsvorm",
                  COMPANY_FORMS.map((f) => [f, f]),
                )}
                {field("companyRole", "Jouw functie in de vennootschap", {
                  placeholder: "bv. zaakvoerder, bestuurder, vennoot",
                })}
              </>
            )}
            {(draft.worksVia === "vennootschap" || draft.worksVia === "zelfstandige") && (
              <>
                {field(
                  "vat",
                  "Btw-nummer (BTW / VAT / CIF)",
                  { placeholder: "BE0123456789" },
                  "Met de landletters ervoor.",
                )}
                {draft.worksVia === "vennootschap" && (
                  <>
                    {draft.street.trim() !== "" && (
                      <button
                        type="button"
                        onClick={copyHomeAddress}
                        className="self-start rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
                      >
                        Mijn privéadres overnemen
                      </button>
                    )}
                    {draft.street.trim() !== "" && (
                      <p className="-mt-3 text-xs text-muted-foreground">
                        Daarna kan je alles nog aanpassen, bv. alleen het huisnummer.
                      </p>
                    )}
                    <AddressSearch
                      token={token}
                      label="Zoek het adres van de zetel"
                      onPick={(hit) => setAddress("company", hit)}
                    />
                    {field("companyStreet", "Maatschappelijke zetel: straat en nummer")}
                    <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
                      {field("companyPostalCode", "Postcode")}
                      {field("companyCity", "Plaats")}
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2">
                      {field("companyProvince", "Provincie")}
                      {field("companyCountry", "Land")}
                    </div>
                  </>
                )}
              </>
            )}
            <p className="text-xs text-muted-foreground">
              We vragen geen rijksregisternummer, rekeningnummer of identiteitskaart via deze
              pagina.
            </p>
          </>
        )}

        {step === 4 && (
          <>
            <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
              <Row k="Naam" v={`${draft.firstName} ${draft.lastName}`} />
              <Row k="Privé e-mail" v={draft.email} />
              <Row k="Gsm" v={draft.phone} />
              <Row
                k="Adres"
                v={[
                  draft.street,
                  `${draft.postalCode} ${draft.city}`.trim(),
                  draft.province,
                  draft.country,
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
              <Row k="Functie" v={draft.desiredRole} />
              <Row
                k="Statuut"
                v={
                  {
                    zelfstandige: "zelfstandige",
                    vennootschap: [draft.companyName || "vennootschap", draft.companyRole]
                      .filter(Boolean)
                      .join(", "),
                    "nog-niet": "nog niet zelfstandig",
                    "": "",
                  }[draft.worksVia]
                }
              />
              {draft.worksVia === "vennootschap" && (
                <Row
                  k="Zetel"
                  v={[
                    draft.companyStreet,
                    `${draft.companyPostalCode} ${draft.companyCity}`.trim(),
                    draft.companyProvince,
                    draft.companyCountry,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                />
              )}
            </dl>
            <div className="space-y-1.5">
              <Label htmlFor="f-note">Nog iets wat we moeten weten? (optioneel)</Label>
              <Textarea
                id="f-note"
                rows={3}
                value={draft.note}
                onChange={(e) => set("note", e.target.value)}
              />
            </div>
            <label className="flex items-start gap-3 text-sm leading-relaxed">
              <input
                type="checkbox"
                className="mt-1"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  setErrors(({ consent: _, ...rest }) => rest);
                }}
              />
              <span>
                {state.consentText.replace(
                  " Zie de privacyverklaring op gold-estates.com/privacy.",
                  " ",
                )}
                <a
                  href={privacyPath("nl-be")}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  Privacyverklaring
                </a>
                .
              </span>
            </label>
            {errors["consent"] && <p className="text-sm text-destructive">{errors["consent"]}</p>}
            {Object.keys(errors).filter((k) => k !== "consent" && k !== "form").length > 0 && (
              <p className="text-sm text-destructive">
                Er ontbreekt nog iets. Kijk de stappen hierboven na.
              </p>
            )}
            {errors["form"] && <p className="text-sm text-destructive">{errors["form"]}</p>}
          </>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 0 ? (
            <Button type="button" variant="outline" onClick={() => void go(step - 1)}>
              Terug
            </Button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={() => void go(step + 1)}>
              Volgende
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                if (consent) primeWelcomeVideo();
                void submit();
              }}
              disabled={busy}
            >
              {busy ? "Bezig…" : "Aanmelding versturen"}
            </Button>
          )}
        </div>
      </section>

      <p className="mt-3 h-5 text-xs text-muted-foreground" aria-live="polite">
        {save === "saving" && "Bewaren…"}
        {save === "saved" && "Bewaard. Je kan later verder met dezelfde link."}
        {save === "error" &&
          "Bewaren lukte even niet. We proberen het opnieuw bij je volgende wijziging."}
      </p>
    </Shell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{k}</dt>
      <dd>{v || <span className="text-destructive">ontbreekt</span>}</dd>
    </>
  );
}

/**
 * Type-ahead address search (Photon / OpenStreetMap via our server). Picking a suggestion
 * fills street, postal code, city and country; the fields below stay editable.
 */
function AddressSearch({
  token,
  onPick,
  label = "Zoek je adres",
}: {
  token: string;
  onPick: (hit: AddressHit) => void;
  label?: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AddressHit[]>([]);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 4) {
      setHits([]);
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(() => {
      searchTeamAddress({ data: { token, q: query } })
        .then((r) => {
          if (id === seq.current) {
            setHits(r);
            setOpen(true);
          }
        })
        .catch(() => {
          if (id === seq.current) setHits([]);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [q, token]);

  return (
    <div className="relative space-y-1.5">
      <Label htmlFor={`search-${label}`}>{label}</Label>
      <Input
        id={`search-${label}`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Begin te typen, bv. Nederwijk 94 Latem"
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hits.length > 0}
      />
      <p className="text-xs text-muted-foreground">
        Kies een voorstel, of vul de velden hieronder zelf in.
      </p>
      {open && hits.length > 0 && (
        <ul className="absolute left-0 right-0 top-[4.25rem] z-10 border border-[#d9d3c6] bg-white shadow-md">
          {hits.map((h) => (
            <li key={h.label}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f1ea]"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(h);
                  setQ("");
                  setHits([]);
                  setOpen(false);
                }}
              >
                {h.label}
              </button>
            </li>
          ))}
          <li className="px-3 py-1 text-right text-[10px] text-muted-foreground">
            © OpenStreetMap
          </li>
        </ul>
      )}
    </div>
  );
}
