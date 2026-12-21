import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ConsentText } from "@/components/consent-text";
import { Icon } from "@/components/icons";
import { team, type Listing } from "@/data/gold-estates";
import {
  Q_TYPES,
  Q_WISHES,
  type QType,
  type QWish,
  type Questionnaire,
  type QuestionnaireFilter,
} from "@/data/questionnaires";
import { listingsPath, localeHome, propertyPath, useI18n } from "@/i18n";
import { REGIONS } from "@/lib/areas";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { rememberAdviser } from "@/components/listings/cta-cards";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { countQuestionnaire, questionnaireMatches } from "@/lib/questionnaire.functions";
import { newMetaLeadEventId, trackGenerateLead, trackMetaLead } from "@/lib/trackers";

interface Start {
  total: number;
  towns: Record<string, number>;
  budgets: Record<string, number>;
  projects?: { name: string; units: number; left: number }[];
  at: string;
}

interface Answers {
  type?: QType | "unknown";
  purpose?: string;
  towns: string[];
  wishes: QWish[];
  beds?: number | 0;
  budget?: string;
  when?: string;
  finance?: string;
}

interface Who {
  first: string;
  last: string;
}

/** A choice with its emoji: the emoji makes a screen readable at a glance, as in a chat. */
type Choice = { v: string; e?: string };

const TYPE_EMOJI: Record<QType, string> = {
  apartment: "🏢",
  penthouse: "🌇",
  townhouse: "🏘️",
  villa: "🏡",
};
const PURPOSE: Choice[] = [
  { v: "Tweede verblijf", e: "🌴" },
  { v: "Investeren en verhuren", e: "📈" },
  { v: "Zelf genieten én verhuren", e: "💼" },
  { v: "Overwinteren of pensioen", e: "🌅" },
  { v: "Er gaan wonen", e: "✈️" },
];
const WHEN: Choice[] = [
  { v: "Binnen 3 maanden", e: "⚡" },
  { v: "3 tot 6 maanden" },
  { v: "6 tot 12 maanden" },
  { v: "Later dan 12 maanden" },
  { v: "Ik oriënteer me nog", e: "🤔" },
];
const WISH_EMOJI: Record<QWish, string> = {
  sea: "🌊",
  pool: "🏊",
  golf: "⛳",
  quiet: "🌿",
  town: "🛍️",
};
const BEDS = [
  { v: 0, label: "Maakt niet uit" },
  { v: 1, label: "1+" },
  { v: 2, label: "2+" },
  { v: 3, label: "3+" },
  { v: 4, label: "4+" },
];
const FINANCE: Choice[] = [
  { v: "Eigen middelen", e: "💰" },
  { v: "Deels met een lening in België of Nederland", e: "🏦" },
  { v: "Deels met een lening in Spanje", e: "🇪🇸" },
  { v: "Weet ik nog niet", e: "🤔" },
];

/** "Wij bouwen zelf: Blue Line Residence (61 units, nog 2 vrij), …" from the live projects. */
function ownLine(projects: Start["projects"]): string | null {
  if (!projects?.length) return null;
  const parts = projects.map(
    (p) => `${p.name} (${p.units} units, ${p.left ? `nog ${p.left} vrij` : "uitverkocht"})`,
  );
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} en ${parts.at(-1)}` : parts[0];
  return `Wij bouwen zelf: ${list}`;
}

const TRUST = [
  "500 woningen verkocht, waarvan meer dan 100 in Villajoyosa",
  "4,8 op Google uit 81 reviews (14 december 2026)",
  "Eén Nederlandstalig aanspreekpunt, tot na de sleutels",
];

/**
 * The screens, in order. The questions first; then "build" (we tick off what we checked),
 * "reveal" (the number of matching homes, locked), "name" and "contact" (two short steps), "done".
 */
const QUESTIONS = ["type", "purpose", "when", "towns", "wishes", "beds", "budget", "finance"];
const STEPS = [...QUESTIONS, "build", "reveal", "name", "contact", "done"] as const;
const at = (name: (typeof STEPS)[number]) => STEPS.indexOf(name);

const fmt = (n: number) => new Intl.NumberFormat("nl-BE").format(n);

function toFilter(slug: string, a: Answers): QuestionnaireFilter {
  return {
    slug,
    ...(a.type && a.type !== "unknown" ? { types: [a.type] } : {}),
    ...(a.towns.length ? { towns: a.towns } : {}),
    ...(a.wishes.length ? { wishes: a.wishes } : {}),
    ...(a.beds ? { beds: a.beds } : {}),
    ...(a.budget ? { budget: a.budget } : {}),
  };
}

const TYPE_WORD: Partial<Record<QType, string>> = {
  apartment: "appartement",
  penthouse: "penthouse",
  villa: "villa",
};

/**
 * The website's search with the answers as filters (the search reads plain words: type, place,
 * bedrooms, sea view, golf, maximum price). One area chosen: that town; several: the region.
 */
function searchHref(q: Questionnaire, a: Answers): string {
  const town = a.towns.length === 1 ? q.towns.find((t) => t.id === a.towns[0])?.names[0] : null;
  const max = q.budgets.find((b) => b.id === a.budget)?.max;
  const words = [
    a.type && a.type !== "unknown" ? TYPE_WORD[a.type] : null,
    town ?? q.regionName,
    a.beds ? `${a.beds} slaapkamers` : null,
    a.wishes.includes("sea") ? "zeezicht" : null,
    a.wishes.includes("golf") ? "golf" : null,
    max ? `tot ${max} euro` : null,
    "nieuwbouw",
  ].filter(Boolean);
  const p = new URLSearchParams({ q: words.join(" "), scope: "es" });
  return `${listingsPath("nl-be")}?${p.toString()}`;
}

/**
 * Campaign questionnaire (/nl-be/vragenlijst/<slug>): one tap per screen, then a short
 * "we're checking" sequence, the number of homes from our live stock that match, and the
 * contact details in two short steps to unlock the selection. The advisor is whoever GOAT
 * assigns the lead to.
 */
export function QuestionnaireView({ q, start }: { q: Questionnaire; start: Start | null }) {
  const { formatPrice } = useI18n();
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({ towns: [], wishes: [] });
  const [who, setWho] = useState<Who>({ first: "", last: "" });
  const [count, setCount] = useState<number | null>(start?.total ?? null);
  const [homes, setHomes] = useState<Listing[]>([]);
  const count$ = useServerFn(countQuestionnaire);
  const homes$ = useServerFn(questionnaireMatches);
  const main = useRef<HTMLElement | null>(null);
  const filter = useMemo(() => toFilter(q.slug, a), [q.slug, a]);
  const key = JSON.stringify(filter);
  const name = STEPS[step];

  // The count follows the answers that narrow the search (shown at the reveal).
  useEffect(() => {
    let live = true;
    count$({ data: filter })
      .then((r) => {
        if (live && r) setCount(r.total);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The matching homes are fetched while we "build", so the reveal can show them (locked).
  useEffect(() => {
    if (name !== "build") return;
    homes$({ data: filter })
      .then((h) => setHomes(h ?? []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  // After sending: go straight to the site search filtered on the answers, no thank-you page
  // in between (Bruno, 17 Dec). The lead is already stored and the pixel fired before "done";
  // the short pause only lets the pixel request leave the browser.
  useEffect(() => {
    if (name !== "done") return;
    const t = window.setTimeout(() => window.location.assign(searchHref(q, a)), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  // Focus the new screen for keyboard and screen-reader users.
  useEffect(() => {
    if (step === 0) return;
    main.current?.querySelector<HTMLElement>("h1, h2")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const next = () => setStep((s) => s + 1);
  const back = () => setStep((s) => (s === at("reveal") ? at("build") - 1 : s - 1));
  const pick = (patch: Partial<Answers>) => {
    setA((cur) => ({ ...cur, ...patch }));
    window.setTimeout(next, 260);
  };
  const toggle = <K extends "towns" | "wishes">(k: K, v: Answers[K][number], max = 20) =>
    setA((cur) => {
      const list = cur[k] as string[];
      const on = list.includes(v);
      if (!on && list.length >= max) return cur;
      return { ...cur, [k]: on ? list.filter((x) => x !== v) : [...list, v] };
    });

  const progress = Math.min(1, step / at("done"));
  const canBack = step > 0 && name !== "build" && name !== "done";

  return (
    <div className="lp qn">
      <header className="qn-top">
        <div className="qn-bar">
          {canBack ? (
            <button className="qn-back" type="button" onClick={back}>
              <Icon name="left" />
              <span className="sr-only">Vorige stap</span>
            </button>
          ) : (
            <span className="qn-back" aria-hidden="true" />
          )}
          <a href={localeHome("nl-be")} aria-label="Gold Estates" className="qn-logo">
            <img src="/assets/logo-positive.svg" alt="Gold Estates" width={170} height={31} />
          </a>
          <span className="qn-back" aria-hidden="true" />
        </div>
        <div
          className="qn-progress"
          role="progressbar"
          aria-label="Voortgang"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <span style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
        </div>
      </header>

      <main className="qn-main" ref={main}>
        <div className="qn-screen" key={step}>
          {name === "type" && (
            <>
              <h1 className="qn-h" tabIndex={-1}>
                Welke woning zoek je aan de {q.regionName}?
              </h1>
              <Options>
                {(Object.keys(Q_TYPES) as QType[]).map((t) => (
                  <Option
                    key={t}
                    emoji={TYPE_EMOJI[t]}
                    on={a.type === t}
                    onClick={() => pick({ type: t })}
                  >
                    {Q_TYPES[t].label}
                  </Option>
                ))}
                <Option
                  emoji="🤔"
                  on={a.type === "unknown"}
                  onClick={() => pick({ type: "unknown" })}
                >
                  Weet ik nog niet
                </Option>
              </Options>
              <ul className="qn-trust">
                {[ownLine(start?.projects), ...TRUST].filter(Boolean).map((t) => (
                  <li key={t!}>
                    <Icon name="check" /> {t}
                  </li>
                ))}
              </ul>
            </>
          )}

          {name === "purpose" && (
            <Single
              title={`Wat is je belangrijkste doel aan de ${q.regionName}?`}
              items={PURPOSE}
              value={a.purpose}
              onPick={(v) => pick({ purpose: v })}
            />
          )}

          {name === "when" && (
            <Single
              title="Wanneer wil je kopen?"
              items={WHEN}
              value={a.when}
              onPick={(v) => pick({ when: v })}
            />
          )}

          {name === "towns" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Welke gebieden spreken je aan?
              </h2>
              <p className="qn-sub">
                Kies alles wat je zou overwegen, dan zoeken we in al die gebieden tegelijk.
              </p>
              <Options>
                <Option
                  emoji="🗺️"
                  multi
                  on={a.towns.length === 0}
                  onClick={() => setA((c) => ({ ...c, towns: [] }))}
                >
                  Heel de {q.regionName}
                </Option>
                {q.towns.map((t) => (
                  <Option
                    key={t.id}
                    multi
                    on={a.towns.includes(t.id)}
                    onClick={() => toggle("towns", t.id)}
                  >
                    {t.label}
                  </Option>
                ))}
              </Options>
              <NextButton onClick={next} />
            </>
          )}

          {name === "wishes" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Wat moet er zeker bij?
              </h2>
              <p className="qn-sub">Kies er hoogstens drie, of ga gewoon verder.</p>
              <Options>
                {(Object.keys(Q_WISHES) as QWish[]).map((w) => (
                  <Option
                    key={w}
                    emoji={WISH_EMOJI[w]}
                    multi
                    on={a.wishes.includes(w)}
                    onClick={() => toggle("wishes", w, 3)}
                  >
                    {Q_WISHES[w].label}
                  </Option>
                ))}
              </Options>
              <NextButton onClick={next} />
            </>
          )}

          {name === "beds" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Hoeveel slaapkamers minstens?
              </h2>
              <Options>
                {BEDS.map((b) => (
                  <Option
                    key={b.v}
                    emoji={b.v ? "🛏️" : undefined}
                    on={a.beds === b.v}
                    onClick={() => pick({ beds: b.v })}
                  >
                    {b.label}
                  </Option>
                ))}
              </Options>
            </>
          )}

          {name === "budget" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Wat is je budget?
              </h2>
              <Options>
                {q.budgets.map((b) => (
                  <Option key={b.id} on={a.budget === b.id} onClick={() => pick({ budget: b.id })}>
                    {b.label}
                  </Option>
                ))}
              </Options>
            </>
          )}

          {name === "finance" && (
            <Single
              title="Hoe wil je de aankoop betalen?"
              note="Twijfel je? We brengen je in contact met een bank of adviseur. Wij geven zelf geen financieringsadvies."
              items={FINANCE}
              value={a.finance}
              onPick={(v) => pick({ finance: v })}
            />
          )}

          {name === "build" && (
            <Build q={q} a={a} total={start?.total ?? null} count={count} onDone={next} />
          )}

          {name === "reveal" && <Reveal count={count} homes={homes} onNext={next} />}

          {name === "name" && (
            <NameStep
              who={who}
              onNext={(w) => {
                setWho(w);
                next();
              }}
            />
          )}

          {name === "contact" && <ContactStep q={q} a={a} who={who} count={count} onDone={next} />}

          {name === "done" && (
            <div className="qn-done" role="status">
              <p className="qn-sub">
                <span aria-hidden="true">🔎</span> Je selectie wordt geopend…
              </p>
              <a className="btn btn-gold" href={searchHref(q, a)}>
                Bekijk je selectie <Icon name="arrow" />
              </a>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Options({ children }: { children: ReactNode }) {
  return <div className="qn-opts">{children}</div>;
}

/** One answer: emoji, label and a round tick on the right (square for "choose several"). */
function Option({
  emoji,
  on,
  multi,
  onClick,
  children,
}: {
  emoji?: string | undefined;
  on: boolean;
  multi?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`qn-opt${on ? " is-on" : ""}`}
      aria-pressed={multi ? on : undefined}
      onClick={onClick}
    >
      {emoji && (
        <span className="qn-emoji" aria-hidden="true">
          {emoji}
        </span>
      )}
      <span className="qn-opt-label">{children}</span>
      <span className={`qn-tick${multi ? " is-multi" : ""}`} aria-hidden="true">
        {on && <Icon name="check" />}
      </span>
    </button>
  );
}

function Single({
  title,
  note,
  items,
  value,
  onPick,
}: {
  title: string;
  note?: string;
  items: Choice[];
  value: string | undefined;
  onPick: (v: string) => void;
}) {
  return (
    <>
      <h2 className="qn-h" tabIndex={-1}>
        {title}
      </h2>
      <Options>
        {items.map((c) => (
          <Option key={c.v} emoji={c.e} on={value === c.v} onClick={() => onPick(c.v)}>
            {c.v}
          </Option>
        ))}
      </Options>
      {note && <p className="qn-small">{note}</p>}
    </>
  );
}

function NextButton({ onClick, label = "Verder" }: { onClick: () => void; label?: string }) {
  return (
    <div className="qn-next">
      <button className="btn btn-gold qn-cta" type="button" onClick={onClick}>
        {label} <Icon name="arrow" />
      </button>
    </div>
  );
}

/** The advisors: the lead is assigned in GOAT, and that advisor follows up in their own name. */
const ADVISORS = team.filter((m) => m.id !== "brunoDt" && m.id !== "brunoVdd");

function Advisor() {
  return (
    <div className="qn-advisor">
      <span className="qn-faces" aria-hidden="true">
        {ADVISORS.map((m) => (
          <img key={m.id} src={m.photo} alt="" width={44} height={44} loading="lazy" />
        ))}
      </span>
      <span>
        <strong>Eén vaste adviseur voor jou</strong>
        Nederlandstalig, van de eerste vraag tot na de sleutels
      </span>
    </div>
  );
}

const SCAN_MS = 5200;

/** Fixed, evenly spread points for the radar (the same on every visit). */
const DOTS = Array.from({ length: 44 }, (_, i) => {
  const ang = (i * 137.5 * Math.PI) / 180;
  const r = 22 + ((i * 53) % 90);
  return { x: 120 + r * Math.cos(ang), y: 120 + r * Math.sin(ang), at: ang % (2 * Math.PI) };
});

/**
 * "We scannen de regio": a radar sweeps twice over the coast while the visitor's own answers
 * pass by; points light up as the beam passes, then only the share that matches stays lit
 * (Bruno, 17 Dec: own animation, not Directimo's). The numbers are the live counts: the
 * whole regional stock while scanning, the matching homes at the end.
 */
function Build({
  q,
  a,
  total,
  count,
  onDone,
}: {
  q: Questionnaire;
  a: Answers;
  total: number | null;
  count: number | null;
  onDone: () => void;
}) {
  const [t, setT] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speed = reduce ? 3 : 1;
    const t0 = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const el = (now - t0) * speed;
      setT(el);
      if (el < SCAN_MS + 1300) id = requestAnimationFrame(tick);
      else done.current();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  const lines = [
    `📍 ${
      a.towns.length
        ? q.towns
            .filter((x) => a.towns.includes(x.id))
            .map((x) => x.label)
            .join(", ")
        : `Heel de ${q.regionName}`
    }`,
    a.type && a.type !== "unknown" ? `🏠 ${Q_TYPES[a.type].label}` : "🏠 Elk type woning",
    a.beds ? `🛏️ ${a.beds} slaapkamers of meer` : "🛏️ Elk aantal slaapkamers",
    `💶 ${q.budgets.find((b) => b.id === a.budget)?.label ?? "Elk budget"}`,
    a.wishes.length ? `✨ ${a.wishes.map((w) => Q_WISHES[w].label).join(", ")}` : "✨ Jouw wensen",
  ];
  const scan = Math.min(1, t / SCAN_MS);
  const ang = scan * 4 * Math.PI;
  const line = lines[Math.min(lines.length - 1, Math.floor(scan * lines.length))];
  const finished = t >= SCAN_MS;
  const keep = total && count != null ? Math.max(1, Math.round((count / total) * DOTS.length)) : 6;
  const scanned = total ? Math.round(total * Math.min(1, scan * 1.15)) : null;

  return (
    <div className="qn-build qn-radar" role="status">
      <h2 className="qn-h" tabIndex={-1}>
        We scannen{" "}
        <em>{a.towns.length === 1 ? (lines[0] ?? "").slice(3) : `de ${q.regionName}`}</em> voor jou…
      </h2>
      <svg viewBox="0 0 240 240" className="qn-radar-svg" aria-hidden="true">
        <defs>
          <linearGradient id="qn-sweep" x1="0" x2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        {[112, 80, 48].map((r) => (
          <circle key={r} cx="120" cy="120" r={r} className="qn-radar-ring" />
        ))}
        <path d="M10 150 C60 120 90 160 130 128 S200 96 232 118" className="qn-radar-coast" />
        {DOTS.map((d, i) => {
          const lit = ang >= d.at + Math.PI / 2 || ang >= d.at + Math.PI * 2.5;
          const fade = finished && i >= keep;
          return (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={lit && !fade ? 4 : 3.2}
              className={`qn-radar-dot${lit ? " is-lit" : ""}${fade ? " is-out" : ""}`}
            />
          );
        })}
        {!finished && (
          <path
            d="M120 120 L232 120 A112 112 0 0 0 199 41 Z"
            fill="url(#qn-sweep)"
            transform={`rotate(${(ang * 180) / Math.PI} 120 120)`}
          />
        )}
      </svg>
      <p className="qn-radar-line" key={finished ? "end" : line}>
        {finished ? "Gevonden. Wat niet past, valt af." : line}
      </p>
      <p className="qn-radar-num">
        <strong>{finished && count != null ? count : (scanned ?? "…")}</strong>{" "}
        <span>{finished && count != null ? "woningen passen bij jou" : "woningen gescand"}</span>
      </p>
    </div>
  );
}

/** Counts up from 0 to n (once). */
function useCountUp(n: number | null) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (n == null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(n);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1100);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [n]);
  return v;
}

/** The number of matching homes, and a locked peek at them: details unlock the selection. */
function Reveal({
  count,
  homes,
  onNext,
}: {
  count: number | null;
  homes: Listing[];
  onNext: () => void;
}) {
  const shown = useCountUp(count);
  if (count == null)
    return (
      <div className="qn-reveal" role="status">
        <span className="qn-spin" aria-hidden="true" />
      </div>
    );
  return (
    <div className="qn-reveal">
      <span className="qn-sparkle" aria-hidden="true">
        <Icon name="spark" />
      </span>
      <p className="qn-big" aria-live="polite" aria-label={fmt(count)}>
        {fmt(shown)}
      </p>
      <h2 className="qn-h" tabIndex={-1}>
        {count === 1 ? "woning past" : "woningen passen"} bij wat je zoekt
      </h2>
      {homes.length > 0 && (
        <div className="qn-locked" aria-hidden="true">
          {homes.slice(0, 3).map((h) => (
            <span key={h.id}>{h.img && <img src={h.img} alt="" />}</span>
          ))}
          <span className="qn-lock">
            <Icon name="lock" />
          </span>
        </div>
      )}
      <p className="qn-sub">
        Nog twee korte stappen en we ontgrendelen jouw volledige selectie, met een vaste adviseur
        voor jouw regio.
      </p>
      <div className="qn-dock">
        <button className="btn btn-gold qn-cta" type="button" onClick={onNext}>
          Ontgrendel mijn selectie <Icon name="arrow" />
        </button>
      </div>
      <p className="qn-proof">
        <span className="qn-stars" aria-hidden="true">
          ★★★★★
        </span>{" "}
        4,8 op Google (81 reviews) · 500 woningen verkocht
      </p>
    </div>
  );
}

function NameStep({ who, onNext }: { who: Who; onNext: (w: Who) => void }) {
  const [err, setErr] = useState("");
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const first = String(data.get("first") ?? "").trim();
    const last = String(data.get("last") ?? "").trim();
    if (!first || !last) {
      setErr(first ? "Vul je achternaam in." : "Vul je voornaam in.");
      e.currentTarget
        .querySelector<HTMLInputElement>(first ? "[name=last]" : "[name=first]")
        ?.focus();
      return;
    }
    onNext({ first, last });
  };
  return (
    <>
      <h2 className="qn-h" tabIndex={-1}>
        Hoe heet je? <span aria-hidden="true">👋</span>
      </h2>
      <p className="qn-sub">We zijn er bijna.</p>
      <form className="qn-form dl-form" noValidate onSubmit={onSubmit}>
        <label>
          <span>Voornaam</span>
          <input name="first" defaultValue={who.first} autoComplete="given-name" autoFocus />
        </label>
        <label>
          <span>Achternaam</span>
          <input name="last" defaultValue={who.last} autoComplete="family-name" />
        </label>
        <p className="form-status" role="status">
          {err}
        </p>
        <button className="btn btn-gold qn-cta" type="submit">
          Verder <Icon name="arrow" />
        </button>
      </form>
    </>
  );
}

function ContactStep({
  q,
  a,
  who,
  count,
  onDone,
}: {
  q: Questionnaire;
  a: Answers;
  who: Who;
  count: number | null;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState("");
  const [fieldErr, setFieldErr] = useState<{ field: "email" | "phone"; msg: string } | null>(null);
  const [sending, setSending] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();

  const summary = () => {
    const town = a.towns.length
      ? q.towns
          .filter((x) => a.towns.includes(x.id))
          .map((x) => x.label)
          .join(", ")
      : `Heel de ${q.regionName}`;
    const budget = q.budgets.find((b) => b.id === a.budget)?.label;
    const beds = a.beds ? `${a.beds} of meer` : "Maakt niet uit";
    return [
      `Vragenlijst ${q.regionName}`,
      `Woning: ${a.type && a.type !== "unknown" ? Q_TYPES[a.type].label : "Weet ik nog niet"}`,
      a.purpose && `Doel: ${a.purpose}`,
      `Gebied: ${town}`,
      a.wishes.length && `Moet erbij: ${a.wishes.map((w) => Q_WISHES[w].label).join(", ")}`,
      `Slaapkamers: ${beds}`,
      budget && `Budget: ${budget}`,
      a.when && `Termijn: ${a.when}`,
      a.finance && `Betaling: ${a.finance}`,
      count != null && `Passende woningen op de site: ${count}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const value = (n: string) =>
      (form.querySelector<HTMLInputElement>(`input[name=${n}]`)?.value ?? "").trim();
    // The browser's type=email check accepts "name@domain" without an extension, but the
    // server (and every CRM after it) rejects that, so check for a dot after the @.
    const bad: { field: "email" | "phone"; msg: string } | null =
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value("email"))
        ? { field: "email", msg: t.talk.errEmail }
        : (value("phone").match(/[0-9]/g) ?? []).length < 8
          ? { field: "phone", msg: t.talk.errPhone }
          : null;
    setFieldErr(bad);
    if (bad) {
      setStatus("");
      form.querySelector<HTMLInputElement>(`input[name=${bad.field}]`)?.focus();
      return;
    }
    if (!form.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked) {
      setStatus(t.talk.errConsent);
      return;
    }
    const data = new FormData(form);
    const { first, last } = who;
    const lead = {
      name: [first, last].filter(Boolean).join(" "),
      firstName: first,
      lastName: last,
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      interest: "es" as const,
      message: summary(),
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: String(data.get("website") ?? ""),
    };
    const places = q.towns
      .filter((x) => a.towns.includes(x.id))
      .flatMap((x) => x.names)
      .slice(0, 12);
    if (lead.website) {
      void sendLead({ data: { ...lead, form: q.formKey, ...leadContext() } }).catch(() => {});
      onDone();
      return;
    }
    setSending(true);
    setStatus(t.talk.sending);
    try {
      const proof = await guard.proof();
      const context = leadContext();
      const metaEventId = newMetaLeadEventId();
      const result = (await sendLead({
        data: {
          ...lead,
          ...proof,
          form: q.formKey,
          ...context,
          ...(metaEventId
            ? {
                meta: {
                  ...("meta" in context && context.meta ? context.meta : {}),
                  event_id: metaEventId,
                },
              }
            : {}),
          ...behaviourFields(),
          alert: {
            country: "es",
            places,
            regions: [REGIONS.find((r) => r.key === q.regionKey)?.db ?? q.regionName],
          },
        },
      })) as {
        ok: boolean;
        visitor?: string;
        adviser?: string | null;
        metaExternalId?: string;
      };
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor(result.visitor);
      if (result.adviser) rememberAdviser(result.adviser);
      trackLeadSubmission(withStoredPhone(lead, result), q.formKey);
      trackGenerateLead({ form: q.formKey, language: locale.code });
      const stored = withStoredPhone(lead, result);
      trackMetaLead({
        form: q.formKey,
        region: q.regionName,
        eventId: metaEventId,
        user: {
          email: stored.email,
          phone: stored.phone,
          firstName: stored.firstName,
          lastName: stored.lastName,
          externalId: result.metaExternalId,
        },
      });
      setStatus("");
      onDone();
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <h2 className="qn-h" tabIndex={-1}>
        Waar mogen we jouw selectie naartoe sturen, {who.first}? <span aria-hidden="true">📩</span>
      </h2>
      <p className="qn-sub">
        Je adviseur stuurt ze persoonlijk door en belt je kort om ze samen te overlopen.
      </p>
      <form className="qn-form dl-form" noValidate onSubmit={onSubmit} aria-busy={sending}>
        <label className="hp-field" aria-hidden="true">
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
        <label>
          <span>{t.talk.email}</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            autoFocus
            aria-invalid={fieldErr?.field === "email" || undefined}
            aria-describedby={fieldErr?.field === "email" ? "qn-err-email" : undefined}
            onInput={() => fieldErr?.field === "email" && setFieldErr(null)}
          />
          {fieldErr?.field === "email" && (
            <small className="qn-field-err" id="qn-err-email">
              {fieldErr.msg} Bijvoorbeeld: naam@gmail.com
            </small>
          )}
        </label>
        <label>
          <span>Gsm</span>
          <input
            name="phone"
            type="tel"
            required
            pattern="[^0-9]*([0-9][^0-9]*){8,}"
            autoComplete="tel"
            aria-invalid={fieldErr?.field === "phone" || undefined}
            aria-describedby={fieldErr?.field === "phone" ? "qn-err-phone" : undefined}
            onInput={() => fieldErr?.field === "phone" && setFieldErr(null)}
          />
          {fieldErr?.field === "phone" && (
            <small className="qn-field-err" id="qn-err-phone">
              {fieldErr.msg}
            </small>
          )}
        </label>
        <label className="dl-check">
          <input type="checkbox" required /> <ConsentText />
        </label>
        {guard.widget}
        <p className="form-status" role="status">
          {status}
        </p>
        <button className="btn btn-gold qn-cta" type="submit" disabled={sending}>
          {sending ? t.talk.sending : "Ontgrendel mijn selectie"} <Icon name="lock" />
        </button>
        <p className="qn-small">Gratis en vrijblijvend. Antwoord binnen 1 werkdag.</p>
      </form>
      <Advisor />
    </>
  );
}
