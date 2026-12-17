import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
import { localeHome, propertyPath, useI18n } from "@/i18n";
import { REGIONS } from "@/lib/areas";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { countQuestionnaire, questionnaireMatches } from "@/lib/questionnaire.functions";
import { trackGenerateLead } from "@/lib/trackers";

interface Start {
  total: number;
  towns: Record<string, number>;
  budgets: Record<string, number>;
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
  visit?: string;
}

const PURPOSE = [
  "Tweede verblijf",
  "Investeren en verhuren",
  "Zelf genieten én verhuren",
  "Overwinteren of pensioen",
  "Er gaan wonen",
];
const BEDS = [
  { v: 0, label: "Maakt niet uit" },
  { v: 1, label: "1 of meer" },
  { v: 2, label: "2 of meer" },
  { v: 3, label: "3 of meer" },
  { v: 4, label: "4 of meer" },
];
const WHEN = [
  "Binnen 3 maanden",
  "3 tot 6 maanden",
  "6 tot 12 maanden",
  "Later dan 12 maanden",
  "Ik oriënteer me nog",
];
const FINANCE = [
  "Eigen middelen",
  "Deels met een lening in België of Nederland",
  "Deels met een lening in Spanje",
  "Weet ik nog niet",
];
const VISIT = [
  "Ja, ik ken de streek al",
  "Nee, ik wil graag mee op infotrip",
  "Eerst een online gesprek",
];

const TRUST = [
  "Wij bouwen zelf: Blue Line Residence, Gran Mirador en Pure Sea opgeleverd",
  "500 verkopen, waarvan meer dan 100 in Villajoyosa",
  "4,8 op Google uit 81 reviews (14 december 2026)",
  "Eén Nederlandstalig aanspreekpunt, tot na de sleutels",
];

/** The question screens, in order; "reveal" and "contact" follow, then "done". */
const STEPS = ["type", "purpose", "towns", "wishes", "beds", "budget", "when", "finance", "visit"];
const QUESTIONS = STEPS.length;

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

/**
 * Campaign questionnaire (/nl-be/vragenlijst/<slug>): one question per screen, tap = next, a live
 * count of the matching homes in the top bar. After the last question: the count, then the
 * contact step (sendLead, form key per region), then a few matching homes. The advisor is whoever GOAT assigns the lead to.
 */
export function QuestionnaireView({ q, start }: { q: Questionnaire; start: Start | null }) {
  const { formatPrice } = useI18n();
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({ towns: [], wishes: [] });
  const [count, setCount] = useState<number | null>(start?.total ?? null);
  const [relaxed, setRelaxed] = useState<string[]>([]);
  const [homes, setHomes] = useState<Listing[]>([]);
  const count$ = useServerFn(countQuestionnaire);
  const homes$ = useServerFn(questionnaireMatches);
  const main = useRef<HTMLElement | null>(null);
  const filter = useMemo(() => toFilter(q.slug, a), [q.slug, a]);
  const key = JSON.stringify(filter);

  // The live count follows the answers that narrow the search.
  useEffect(() => {
    let live = true;
    count$({ data: filter })
      .then((r) => {
        if (!live || !r) return;
        setCount(r.total);
        setRelaxed(r.relaxed);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Focus the new question for keyboard and screen-reader users.
  useEffect(() => {
    if (step === 0) return;
    main.current?.querySelector<HTMLElement>("h1, h2")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const next = () => setStep((s) => s + 1);
  const pick = (patch: Partial<Answers>) => {
    setA((cur) => ({ ...cur, ...patch }));
    window.setTimeout(next, 160);
  };
  const toggle = <K extends "towns" | "wishes">(k: K, v: Answers[K][number], max = 20) =>
    setA((cur) => {
      const list = cur[k] as string[];
      const on = list.includes(v);
      if (!on && list.length >= max) return cur;
      return { ...cur, [k]: on ? list.filter((x) => x !== v) : [...list, v] };
    });

  const stage =
    step < QUESTIONS
      ? "question"
      : step === QUESTIONS
        ? "reveal"
        : step === QUESTIONS + 1
          ? "contact"
          : "done";
  const progress = Math.min(1, step / (QUESTIONS + 1));
  const opt = (selected: boolean) => `qn-opt${selected ? " is-on" : ""}`;

  return (
    <div className="lp qn">
      <header className="qn-top">
        <div className="qn-bar">
          {step > 0 && stage !== "done" ? (
            <button className="qn-back" type="button" onClick={() => setStep((s) => s - 1)}>
              <Icon name="left" />
              <span className="sr-only">Vorige vraag</span>
            </button>
          ) : (
            <span className="qn-back" aria-hidden="true" />
          )}
          <a href={localeHome("nl-be")} aria-label="Gold Estates" className="qn-logo">
            <img src="/assets/logo-positive.svg" alt="Gold Estates" width={170} height={31} />
          </a>
          <span className="qn-count" aria-live="polite">
            {count == null ? (
              ""
            ) : (
              <>
                <strong>{fmt(count)}</strong> {count === 1 ? "woning past" : "woningen passen"}
              </>
            )}
          </span>
        </div>
        <div
          className="qn-progress"
          role="progressbar"
          aria-label="Voortgang"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      </header>

      <main className="qn-main" ref={main}>
        <div className="qn-screen" key={step}>
          {step === 0 && (
            <>
              <h1 tabIndex={-1}>{q.headline}</h1>
              <p className="qn-lead">{q.lead}</p>
              <h2 className="qn-q">Wat voor woning zoek je?</h2>
              <div className="qn-opts">
                {(Object.keys(Q_TYPES) as QType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={opt(a.type === t)}
                    onClick={() => pick({ type: t })}
                  >
                    {Q_TYPES[t].label}
                  </button>
                ))}
                <button
                  type="button"
                  className={opt(a.type === "unknown")}
                  onClick={() => pick({ type: "unknown" })}
                >
                  Weet ik nog niet
                </button>
              </div>
            </>
          )}

          {STEPS[step] === "purpose" && (
            <Single
              title="Wat wil je ermee doen?"
              items={PURPOSE}
              value={a.purpose}
              onPick={(v) => pick({ purpose: v })}
            />
          )}

          {STEPS[step] === "towns" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Waar aan de {q.regionName}?
              </h2>
              <p className="qn-sub">Kies er gerust meerdere.</p>
              <div className="qn-opts qn-opts-2">
                <button
                  type="button"
                  className={opt(a.towns.length === 0)}
                  onClick={() => setA((c) => ({ ...c, towns: [] }))}
                >
                  Heel de {q.regionName}
                  {start && <small>{fmt(start.total)}</small>}
                </button>
                {q.towns.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={a.towns.includes(t.id)}
                    className={opt(a.towns.includes(t.id))}
                    onClick={() => toggle("towns", t.id)}
                  >
                    {t.label}
                    {start?.towns[t.id] != null && <small>{fmt(start.towns[t.id]!)}</small>}
                  </button>
                ))}
              </div>
              <NextButton onClick={next} />
            </>
          )}

          {STEPS[step] === "wishes" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Wat moet er zeker bij?
              </h2>
              <p className="qn-sub">Hoogstens drie. Geen voorkeur? Ga gewoon verder.</p>
              <div className="qn-opts">
                {(Object.keys(Q_WISHES) as QWish[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={a.wishes.includes(w)}
                    className={opt(a.wishes.includes(w))}
                    onClick={() => toggle("wishes", w, 3)}
                  >
                    {Q_WISHES[w].label}
                  </button>
                ))}
              </div>
              <NextButton onClick={next} />
            </>
          )}

          {STEPS[step] === "beds" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Hoeveel slaapkamers minstens?
              </h2>
              <div className="qn-opts">
                {BEDS.map((b) => (
                  <button
                    key={b.v}
                    type="button"
                    className={opt(a.beds === b.v)}
                    onClick={() => pick({ beds: b.v })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {STEPS[step] === "budget" && (
            <>
              <h2 className="qn-h" tabIndex={-1}>
                Wat is je budget?
              </h2>
              <div className="qn-opts">
                {q.budgets.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={opt(a.budget === b.id)}
                    onClick={() => pick({ budget: b.id })}
                  >
                    {b.label}
                    {start?.budgets[b.id] != null && <small>{fmt(start.budgets[b.id]!)}</small>}
                  </button>
                ))}
              </div>
            </>
          )}

          {STEPS[step] === "when" && (
            <Single
              title="Wanneer wil je kopen?"
              items={WHEN}
              value={a.when}
              onPick={(v) => pick({ when: v })}
            />
          )}

          {STEPS[step] === "finance" && (
            <Single
              title="Hoe wil je de aankoop betalen?"
              note="Twijfel je? We brengen je in contact met een bank of adviseur. Wij geven zelf geen financieringsadvies."
              items={FINANCE}
              value={a.finance}
              onPick={(v) => pick({ finance: v })}
            />
          )}

          {STEPS[step] === "visit" && (
            <Single
              title="Ben je al ter plaatse geweest?"
              items={VISIT}
              value={a.visit}
              onPick={(v) => pick({ visit: v })}
            />
          )}

          {stage === "reveal" && <Reveal q={q} count={count} relaxed={relaxed} onNext={next} />}

          {stage === "contact" && (
            <ContactStep
              q={q}
              a={a}
              count={count}
              onDone={() => {
                setStep(QUESTIONS + 2);
                homes$({ data: filter })
                  .then((h) => setHomes(h ?? []))
                  .catch(() => {});
              }}
            />
          )}

          {stage === "done" && (
            <div className="qn-done">
              <Advisor />
              <h2 className="qn-h" tabIndex={-1}>
                Goed dat je de stap zet. Je adviseur neemt binnen 1 werkdag contact met je op.
              </h2>
              <p className="qn-sub">
                Hij of zij stelt jouw selectie samen, met prijzen, plannen en per project één
                eerlijk aandachtspunt. Hier alvast{" "}
                {homes.length === 1 ? "een woning" : "enkele woningen"} die bij je antwoorden
                passen.
              </p>
              {homes.length > 0 && (
                <ul className="qn-homes">
                  {homes.map((h) => (
                    <li key={h.id}>
                      <a href={propertyPath("nl-be", h.id, h.slug)}>
                        {h.img && <img src={h.img} alt="" loading="lazy" />}
                        <span className="qn-home-text">
                          <strong>{h.title}</strong>
                          <span>
                            {h.town}
                            {h.beds ? ` · ${h.beds} slpk` : ""}
                            {h.m2 ? ` · ${h.m2} m²` : ""}
                          </span>
                          <span className="qn-price">{formatPrice(h.price)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <a className="btn btn-gold" href={`/nl-be/regios/${q.slug}`}>
                Bekijk het hele aanbod aan de {q.regionName} <Icon name="arrow" />
              </a>
              <p className="qn-small">Prijzen zonder belastingen en aankoopkosten.</p>
            </div>
          )}
        </div>
      </main>

      {stage === "question" && (
        <footer className="qn-trust">
          <ul>
            {TRUST.map((t) => (
              <li key={t}>
                <Icon name="check" /> {t}
              </li>
            ))}
          </ul>
        </footer>
      )}
    </div>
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
  items: string[];
  value: string | undefined;
  onPick: (v: string) => void;
}) {
  return (
    <>
      <h2 className="qn-h" tabIndex={-1}>
        {title}
      </h2>
      <div className="qn-opts">
        {items.map((v) => (
          <button
            key={v}
            type="button"
            className={`qn-opt${value === v ? " is-on" : ""}`}
            onClick={() => onPick(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {note && <p className="qn-small">{note}</p>}
    </>
  );
}

function NextButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="qn-next">
      <button className="btn btn-gold" type="button" onClick={onClick}>
        Verder <Icon name="arrow" />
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

/** "We zetten jouw selectie klaar…", then the number of matching homes. */
function Reveal({
  q,
  count,
  relaxed,
  onNext,
}: {
  q: Questionnaire;
  count: number | null;
  relaxed: string[];
  onNext: () => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 1400);
    return () => window.clearTimeout(id);
  }, []);
  if (!ready || count == null)
    return (
      <div className="qn-reveal" role="status">
        <span className="qn-spin" aria-hidden="true" />
        <p>We zetten jouw selectie klaar…</p>
      </div>
    );
  return (
    <div className="qn-reveal is-ready">
      <p className="qn-big" aria-live="polite">
        {fmt(count)}
      </p>
      <h2 className="qn-h" tabIndex={-1}>
        {count === 1 ? "nieuwbouwwoning past" : "nieuwbouwwoningen passen"} bij wat je zoekt
      </h2>
      {relaxed.length > 0 && (
        <p className="qn-sub">
          Niets paste op al je antwoorden samen, dus we hebben er een paar losgelaten. Je adviseur
          zoekt ook buiten het online aanbod.
        </p>
      )}
      <p className="qn-sub">
        Je adviseur kiest er de woningen uit die echt bij jou passen, met prijzen, plannen en per
        project één eerlijk aandachtspunt.
      </p>
      <button className="btn btn-gold qn-cta" type="button" onClick={onNext}>
        Stuur mij mijn selectie <Icon name="arrow" />
      </button>
      <p className="qn-small">Bron: ons actuele aanbod op gold-estates.com.</p>
    </div>
  );
}

function ContactStep({
  q,
  a,
  count,
  onDone,
}: {
  q: Questionnaire;
  a: Answers;
  count: number | null;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState("");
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
      a.visit && `Bezoek: ${a.visit}`,
      count != null && `Passende woningen op de site: ${count}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const missing = [...form.querySelectorAll<HTMLInputElement>("[required]")].find((el) =>
      el.type === "checkbox" ? !el.checked : !el.value.trim() || !el.checkValidity(),
    );
    if (missing) {
      setStatus(
        missing.type === "checkbox"
          ? t.talk.errConsent
          : missing.type === "email"
            ? t.talk.errEmail
            : missing.type === "tel"
              ? t.talk.errPhone
              : missing.name === "last"
                ? t.talk.errLastName
                : t.talk.errFirstName,
      );
      missing.focus();
      return;
    }
    const data = new FormData(form);
    const first = String(data.get("first") ?? "").trim();
    const last = String(data.get("last") ?? "").trim();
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
      const result = (await sendLead({
        data: {
          ...lead,
          ...proof,
          form: q.formKey,
          ...leadContext(),
          ...behaviourFields(),
          alert: {
            country: "es",
            places,
            regions: [REGIONS.find((r) => r.key === q.regionKey)?.db ?? q.regionName],
          },
        },
      })) as { ok: boolean; visitor?: string };
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor(result.visitor);
      trackLeadSubmission(withStoredPhone(lead, result), q.formKey);
      trackGenerateLead({ form: q.formKey, language: locale.code });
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
      <Advisor />
      <h2 className="qn-h" tabIndex={-1}>
        Waar mogen we jouw selectie naartoe sturen?
      </h2>
      <form className="qn-form dl-form" noValidate onSubmit={onSubmit} aria-busy={sending}>
        <label className="hp-field" aria-hidden="true">
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
        <div className="dl-pair">
          <label>
            <span>{t.detail.firstName}*</span>
            <input name="first" required autoComplete="given-name" />
          </label>
          <label>
            <span>{t.detail.lastName}*</span>
            <input name="last" required autoComplete="family-name" />
          </label>
        </div>
        <label>
          <span>{t.talk.email}*</span>
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          <span>Gsm*</span>
          <input
            name="phone"
            type="tel"
            required
            pattern="[^0-9]*([0-9][^0-9]*){8,}"
            autoComplete="tel"
          />
        </label>
        <label className="dl-check">
          <input type="checkbox" required /> <ConsentText />
        </label>
        {guard.widget}
        <p className="form-status" role="status">
          {status}
        </p>
        <button className="btn btn-gold qn-cta" type="submit" disabled={sending}>
          {sending ? t.talk.sending : "Stuur mij mijn selectie"} <Icon name="arrow" />
        </button>
        <p className="qn-small">Antwoord binnen 1 werkdag. Afspraak is afspraak.</p>
      </form>
    </>
  );
}
