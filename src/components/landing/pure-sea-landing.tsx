import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ConsentText } from "@/components/consent-text";
import { Icon } from "@/components/icons";
import { BrigitteTour, NextSteps } from "@/components/landing/pure-sea-chat";
import { ChatMark, PureSeaTalk } from "@/components/landing/pure-sea-talk";
import { Stars } from "@/components/stars";
import type { SocialStyle } from "@/components/pms/campaign-video";
import { META_OK, MetaConsent } from "@/components/meta-consent";
import { googleProfile } from "@/data/gold-estates";
import { chatUrl, openTalk, PURE_SEA_CHAT } from "@/data/pure-sea-chat";
import {
  ABOVE_PRICE,
  BELOW_PRICE,
  DAY,
  FINISHES,
  OTHER_BUDGETS,
  PURE_SEA,
  PURE_SEA_FORM,
  PURE_SEA_FORM_HIGHER,
  PURE_SEA_FORM_OTHER,
  PURE_SEA_IMG,
  PURE_SEA_REF,
  type PureSeaLang,
} from "@/data/pure-sea";
import { legalPath, listingsPath, localeHome, privacyPath, useI18n } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { newMetaLeadEventId, trackChat, trackGenerateLead, trackMetaLead } from "@/lib/trackers";

interface Stock {
  total: number;
  from: number;
}

/**
 * Campaign page of the Pure Sea penthouse (/en/lp/pure-sea-penthouse): the price at once, one
 * day in the home as you scroll (photo, time and the room on the real floor plan), everything
 * included, and three quick questions that open the dossier. Someone with another budget is
 * led on to the rest of our homes and becomes an ordinary lead.
 */
export function PureSeaLanding({ stock }: { stock: Stock | null }) {
  const { t, locale } = useI18n();
  const lang: PureSeaLang = locale.code.startsWith("nl") ? "nl" : "en";
  const c = PURE_SEA[lang];
  const style = useRouterState({
    select: (s) =>
      /(pioneer|driver|harmonizer|analyst)/.exec(
        String((s.location.search as Record<string, unknown>)["utm_content"] ?? ""),
      )?.[1] as SocialStyle | undefined,
  });
  return (
    <div className="pz">
      <header className="pz-hero">
        <picture>
          <source media="(max-width: 760px)" srcSet={PURE_SEA_IMG.heroMobile} />
          <img src={PURE_SEA_IMG.hero} alt="" width={2000} height={1500} fetchPriority="high" />
        </picture>
        <a className="pz-logo" href={localeHome(locale.code)} aria-label="Gold Estates">
          <img src="/assets/logo-negative.svg" alt="" width={200} height={37} />
        </a>
        <ChatBubble lang={lang} className="is-hero" />
        <div className="pz-hero-text">
          <h1>{c.title}</h1>
          <p className="pz-where">{c.where}</p>
          <p className="pz-price">
            <strong>{c.price}</strong>
            <span>{c.priceNote}</span>
          </p>
          <p className="pz-lead">{c.lead[style ?? "default"]}</p>
          <div className="pz-actions">
            <a className="btn btn-gold" href="#dossier">
              {c.ctaDossier} <Icon name="arrow" />
            </a>
            <a className="pz-textlink" href="#dag">
              {c.dayTitle}
            </a>
          </div>
        </div>
      </header>

      <main>
        <Day c={c} />

        <BrigitteTour lang={lang} style={style} />

        <section className="pz-finish">
          <div className="pz-wrap pz-finish-head">
            <h2>{c.finishTitle}</h2>
            <p>{c.finishText}</p>
          </div>
          <ul className="pz-strip" tabIndex={0} aria-label={c.finishTitle}>
            {FINISHES.map((f) => (
              <li key={f.id}>
                <img src={f.img} alt="" width={1080} height={1440} loading="lazy" />
                <h3>{c.finishes[f.id].title}</h3>
                <p>{c.finishes[f.id].text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="pz-all">
          <div className="pz-wrap">
            <h2>{c.allTitle}</h2>
            <p className="pz-price pz-price-big">
              <strong>{c.price}</strong>
              <span>{c.priceNote}</span>
            </p>
            <div className="pz-all-grid">
              <dl>
                {c.facts.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd>{f.value}</dd>
                  </div>
                ))}
              </dl>
              <ul>
                {c.included.map((x) => (
                  <li key={x}>
                    <Icon name="check" /> {x}
                  </li>
                ))}
              </ul>
            </div>
            <a className="btn btn-gold" href="#dossier">
              {c.ctaVisit} <Icon name="arrow" />
            </a>
          </div>
        </section>

        <section className="pz-place">
          <img
            src="/img/pure-sea/luchtfoto-playa-el-torres.webp"
            alt="Playa El Torres, Villajoyosa"
            width={1920}
            height={1080}
            loading="lazy"
          />
          <div className="pz-wrap pz-place-text">
            <div>
              <h2>{c.placeTitle}</h2>
              <p>{c.placeText}</p>
            </div>
            <dl>
              {c.distances.map((d) => (
                <div key={d.label}>
                  <dt>{d.value}</dt>
                  <dd>{d.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="pz-form" id="dossier">
          <div className="pz-wrap pz-form-grid">
            <div className="pz-form-side">
              <h2>{c.formTitle}</h2>
              <p>{c.formText}</p>
              <a href={googleProfile} target="_blank" rel="noopener">
                <Stars /> {c.rating}
              </a>
              <NextSteps lang={lang} />
            </div>
            <Request c={c} lang={lang} stock={stock} />
          </div>
        </section>
      </main>

      <footer className="pz-foot">
        <div className="pz-wrap">
          <p>Gold Estates | International Investments</p>
          <p>{c.office}</p>
          <p>{c.licence}</p>
          <p className="pz-fine">{c.disclaimer}</p>
          <p>
            <a href={legalPath(locale.code)}>{t.legal.nav}</a>{" "}
            <a href={privacyPath(locale.code)}>{t.legal.privacy}</a>
          </p>
        </div>
      </footer>

      <StickyBar c={c} lang={lang} price={c.price} label={c.ctaBar} />
      <ChatBubble lang={lang} className="is-float" />
      <PureSeaTalk lang={lang} style={style} />
    </div>
  );
}

type Copy = (typeof PURE_SEA)[PureSeaLang];

/** The day: the section is several screens tall; the scroll position picks the scene. */
function Day({ c }: { c: Copy }) {
  const box = useRef<HTMLElement>(null);
  const [on, setOn] = useState(0);
  // All photos load as soon as the visitor starts to scroll, so a scene never shows the
  // photo of the one before it.
  const [load, setLoad] = useState(false);
  useEffect(() => {
    let id = 0;
    const read = () => {
      id = 0;
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const p = Math.min(0.999, Math.max(0, -r.top / Math.max(1, span)));
      setOn(Math.floor(p * DAY.length));
    };
    const onScroll = () => {
      setLoad(true);
      id ||= requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  const go = (i: number) => {
    const el = box.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (span * (i + 0.5)) / DAY.length, behavior: "smooth" });
  };
  const s = DAY[on] ?? DAY[0];
  // The beach is not on a plan: the living level stays in view, without a marker.
  const plan = s.plan ?? DAY[1].plan;
  return (
    <section className="pz-day" id="dag" ref={box} aria-label={c.dayTitle}>
      <div className="pz-day-stick">
        <div className="pz-day-photos" aria-hidden="true">
          {DAY.map((d, i) => (
            <img
              key={d.id}
              src={d.img}
              alt=""
              width={1080}
              height={1920}
              loading={load || i < 2 ? "eager" : "lazy"}
              className={i === on ? "is-on" : i < on ? "is-past" : ""}
            />
          ))}
        </div>
        <div className="pz-day-panel">
          <div className="pz-day-head">
            <h2>{c.dayTitle}</h2>
            <p>{c.dayText}</p>
          </div>
          <div className="pz-scenes">
            {DAY.map((d, i) => (
              <article key={d.id} className={i === on ? "is-on" : ""}>
                <p className="pz-time">{d.time}</p>
                <h3>{c.day[d.id].title}</h3>
                <p>{c.day[d.id].text}</p>
              </article>
            ))}
          </div>
          <figure className="pz-plan" aria-hidden="true">
            <div style={{ aspectRatio: `${plan.w} / ${plan.h}` }}>
              <img src={plan.src} alt="" width={plan.w} height={plan.h} />
              {s.plan && <i style={{ left: `${s.x}%`, top: `${s.y}%` }} />}
            </div>
            <figcaption>{plan === DAY[0].plan ? c.planUpper : c.planLiving}</figcaption>
          </figure>
          <nav className="pz-hours" aria-label={c.dayTitle}>
            {DAY.map((d, i) => (
              <button
                key={d.id}
                type="button"
                aria-label={`${d.time} ${c.day[d.id].title}`}
                aria-current={i === on ? "step" : undefined}
                onClick={() => go(i)}
              >
                <span>{d.time}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}

type QuestionId = "budget" | "higher" | "other" | "wish" | "when";
/** The answer to the wish question that asks for a private viewing. */
const VIEWING = 1;

/** Lets the request finish when the visitor leaves the page (browsers allow this up to 64 KB). */
const outliveThePage: typeof fetch = (url, init) =>
  fetch(url, {
    ...init,
    keepalive: typeof init?.body === "string" && new Blob([init.body]).size < 60_000,
  });

/**
 * The budget comes first and picks the route. It fits: wish, timing, contact details, and the
 * dossier opens at once. Higher: the same, plus the range for larger villas. Lower: a warm way
 * on to the rest of our homes, as an ordinary lead.
 */
function Request({ c, lang, stock }: { c: Copy; lang: PureSeaLang; stock: Stock | null }) {
  const { t, locale, formatPrice } = useI18n();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<QuestionId, number>>>({});
  const [first, setFirst] = useState("");
  const [status, setStatus] = useState("");
  const [bad, setBad] = useState("");
  const [sending, setSending] = useState(false);
  // Set when a request did not arrive after all: sends the same request again.
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const other = answers.budget === BELOW_PRICE;
  const higher = answers.budget === ABOVE_PRICE;
  const questions: QuestionId[] = other
    ? ["budget", "other", "when"]
    : higher
      ? ["budget", "higher", "wish", "when"]
      : ["budget", "wish", "when"];
  const STEPS = questions.length + 1;
  const formKey = other ? PURE_SEA_FORM_OTHER : higher ? PURE_SEA_FORM_HIGHER : PURE_SEA_FORM;
  const max = OTHER_BUDGETS[answers.other ?? 0] ?? OTHER_BUDGETS[0]!;
  const visit = !other && answers.wish === VIEWING;

  const move = (n: number) => {
    setStep(n);
    // The next question is read out and stays in view; not on first load.
    requestAnimationFrame(() => head.current?.focus({ preventScroll: true }));
  };
  const pick = (id: QuestionId, v: number) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    move(step + 1);
  };

  /** For our own team (HighLevel, WhatsApp, GOAT): always in Dutch, the kind of lead first. */
  const summary = () => {
    const nl = PURE_SEA.nl;
    const said = (id: QuestionId) => nl[id].options[answers[id] ?? -1] ?? "?";
    return [
      other
        ? "GEWONE LEAD via de Pure Sea-campagne: zoekt een andere woning"
        : higher
          ? `PURE SEA-LEAD, HOGER BUDGET: Penthouse 3.07, Villajoyosa (${nl.price}). Toon ook Las Colinas en VAPF`
          : `PURE SEA-LEAD: Penthouse 3.07, Villajoyosa (${nl.price}), budget past`,
      `Budget: ${said(other ? "other" : higher ? "higher" : "budget")}`,
      ...(other ? [] : [`Wens: ${said("wish")}`]),
      `Termijn: ${said("when")}`,
      `Taal van de lead: ${lang === "nl" ? "Nederlands" : "Engels"}`,
    ].join("\n");
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const v = (n: string) => String(data.get(n) ?? "").trim();
    const wrong: [string, string] | null = !v("first")
      ? ["first", t.talk.errFirstName]
      : !v("last")
        ? ["last", t.talk.errLastName]
        : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("email"))
          ? ["email", t.talk.errEmail]
          : (v("phone").match(/[0-9]/g) ?? []).length < 8
            ? ["phone", t.talk.errPhone]
            : !data.get("consent")
              ? ["consent", t.talk.errConsent]
              : null;
    setBad(wrong?.[0] ?? "");
    if (wrong) {
      setStatus(wrong[1]);
      form.querySelector<HTMLInputElement>(`input[name=${wrong[0]}]`)?.focus();
      return;
    }
    const lead = {
      name: `${v("first")} ${v("last")}`,
      firstName: v("first"),
      lastName: v("last"),
      email: v("email"),
      phone: v("phone"),
      interest: "es" as const,
      message: summary(),
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: v("website"),
    };
    const done = () => {
      setFirst(lead.firstName);
      setStatus("");
      move(STEPS);
    };
    if (lead.website) {
      void sendLead({ data: { ...lead, form: formKey, ...leadContext() } }).catch(() => {});
      done();
      return;
    }
    setSending(true);
    setStatus(t.talk.sending);
    const ask = await askCountryCode(lead.phone, locale.code);
    if (ask) {
      setSending(false);
      setBad("phone");
      setStatus(ask);
      form.querySelector<HTMLInputElement>("input[type=tel]")?.focus();
      return;
    }
    const proof = await guard.proof();
    const askedMeta = !!form.querySelector<HTMLInputElement>(`input[name=${META_OK}]`)?.checked;
    const context = leadContext(askedMeta);
    // The board's automatic airport says nothing about this visitor; only a chosen one goes along.
    const { airport, ...behaviour } = behaviourFields();
    // Everyone counts as a Lead; a fitting budget is reported on top (trackMetaLead,
    // "qualified"), so the ads can later be steered to people with the right budget.
    const eventId = newMetaLeadEventId(askedMeta);
    const request = {
      ...lead,
      ...proof,
      form: formKey,
      ...context,
      ...(eventId
        ? {
            meta: {
              ...("meta" in context && context.meta ? context.meta : {}),
              event_id: eventId,
            },
          }
        : {}),
      ...behaviour,
      ...(airport?.chosen ? { airport } : {}),
      ...(other
        ? {}
        : { property: { title: "Pure Sea Penthouse 3.07, Villajoyosa", ref: PURE_SEA_REF } }),
    };
    const send = async (data: typeof request) => {
      setRetry(null);
      try {
        const result = (await sendLead({ data, fetch: outliveThePage })) as {
          ok: boolean;
          visitor?: string;
          metaExternalId?: string;
        };
        if (!result.ok) throw new Error("not stored");
        rememberVisitor(result.visitor);
        const stored = withStoredPhone(lead, result);
        trackLeadSubmission(stored, formKey);
        trackGenerateLead({ form: formKey, language: locale.code });
        trackMetaLead({
          form: formKey,
          ...(other ? {} : { qualified: "PureSeaQualifiedLead" }),
          region: "Pure Sea Villajoyosa",
          eventId,
          user: {
            email: stored.email,
            phone: stored.phone,
            firstName: stored.firstName,
            lastName: stored.lastName,
            externalId: result.metaExternalId,
          },
        });
      } catch {
        // A security token works once, so the second try goes without it.
        setRetry(() => () => void send({ ...data, token: undefined }));
      }
    };
    // The dossier opens at once; the request goes to our CRM meanwhile (that takes seconds).
    void send(request);
    setSending(false);
    guard.reset();
    done();
  };

  const id = questions[step];
  const q = id && c[id];
  const route = id === "other" ? c.other : id === "higher" ? c.higher : null;
  // The WhatsApp assistant (contact.botWhatsapp) takes it from here, with the home in the message.
  const message = other
    ? c.other.whatsappText
    : visit
      ? c.visitWhatsappText(first)
      : c.whatsappText;
  const whatsapp = (
    <a
      className={`btn ${visit ? "btn-gold" : "btn-line"}`}
      href={chatUrl(message)}
      target="_blank"
      rel="noopener"
      onClick={() => trackChat(visit ? "visit" : "done")}
    >
      {visit ? c.visitWhatsapp : c.whatsapp} <Icon name="phone" />
    </a>
  );
  if (step === STEPS)
    return (
      <div className="pz-card" role="status">
        <h3 ref={head} tabIndex={-1}>
          {other ? c.other.doneTitle(first) : visit ? c.visitDoneTitle(first) : c.doneTitle(first)}
        </h3>
        <p>
          {other
            ? c.other.doneText
            : visit
              ? c.visitDoneText
              : higher
                ? c.higher.doneText
                : c.doneText}
        </p>
        {retry && (
          <p className="pz-retry" role="alert">
            {c.notSent}{" "}
            <button type="button" onClick={retry}>
              {c.sendAgain}
            </button>
          </p>
        )}
        {visit && whatsapp}
        {other ? (
          <a
            className="btn btn-gold"
            href={`${listingsPath(locale.code)}?${new URLSearchParams({ q: c.other.search(max), scope: "es" })}`}
          >
            {c.other.see} <Icon name="arrow" />
          </a>
        ) : (
          <a
            className={`btn ${visit ? "btn-line" : "btn-gold"}`}
            href={c.pdf}
            target="_blank"
            rel="noopener"
          >
            {c.download} <Icon name="arrow" />
          </a>
        )}
        {!visit && whatsapp}
      </div>
    );
  return (
    <div className="pz-card">
      <div className="pz-card-top">
        {step > 0 && (
          <button type="button" onClick={() => move(step - 1)}>
            <Icon name="left" /> {c.back}
          </button>
        )}
        <span>{c.step(step + 1, STEPS)}</span>
        <i style={{ transform: `scaleX(${(step + 1) / STEPS})` }} aria-hidden="true" />
      </div>
      {q ? (
        <div key={id} className="pz-step">
          <h3 ref={head} tabIndex={-1}>
            {route ? route.title : q.q}
          </h3>
          {route && (
            <>
              <p>
                {id === "higher"
                  ? c.higher.text
                  : stock
                    ? c.other.text(
                        (Math.floor(stock.total / 100) * 100).toLocaleString(
                          lang === "nl" ? "nl-BE" : "en-GB",
                        ),
                        formatPrice(stock.from),
                      )
                    : c.other.textNoStock}
              </p>
              <p className="pz-q">{q.q}</p>
            </>
          )}
          {q.options.map((o, i) => (
            <button
              key={o}
              type="button"
              className="pz-opt"
              aria-pressed={answers[id] === i}
              onClick={() => pick(id, i)}
            >
              {o} <Icon name="arrow" />
            </button>
          ))}
        </div>
      ) : (
        <form
          className="dl-form pz-step"
          noValidate
          onSubmit={onSubmit}
          aria-busy={sending}
          onInput={() => bad && setBad("")}
        >
          <h3 ref={head} tabIndex={-1}>
            {other ? c.other.contactTitle : c.contactTitle}
          </h3>
          <label className="hp-field" aria-hidden="true">
            Website
            <input name="website" type="text" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="dl-pair">
            <label>
              <span>{c.first}</span>
              <input name="first" autoComplete="given-name" aria-invalid={bad === "first"} />
            </label>
            <label>
              <span>{c.last}</span>
              <input name="last" autoComplete="family-name" aria-invalid={bad === "last"} />
            </label>
          </div>
          <label>
            <span>{t.talk.email}</span>
            <input name="email" type="email" autoComplete="email" aria-invalid={bad === "email"} />
          </label>
          <label>
            <span>{t.talk.phone}</span>
            <input name="phone" type="tel" autoComplete="tel" aria-invalid={bad === "phone"} />
          </label>
          <label className="dl-check">
            <input name="consent" type="checkbox" aria-invalid={bad === "consent"} />{" "}
            <ConsentText />
          </label>
          <MetaConsent />
          {guard.widget}
          <p className="form-status" role="status">
            {status}
          </p>
          <button className="btn btn-gold" type="submit" disabled={sending}>
            {sending ? t.talk.sending : other ? c.other.submit : c.submit} <Icon name="arrow" />
          </button>
          <p className="pz-note">{c.formNote}</p>
        </form>
      )}
    </div>
  );
}

/** Price and button at the bottom, from below the first screen until the form is in view. */
function StickyBar({
  c,
  lang,
  price,
  label,
}: {
  c: Copy;
  lang: PureSeaLang;
  price: string;
  label: string;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const form = document.getElementById("dossier");
    const read = () => {
      const top = form?.getBoundingClientRect().top ?? Infinity;
      setShow(window.scrollY > window.innerHeight * 0.8 && top > window.innerHeight * 0.7);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  return (
    <div className={`pz-bar${show ? " is-on" : ""}`} inert={!show}>
      <strong>{price}</strong>
      <a className="btn btn-gold" href="#dossier">
        {label} <Icon name="arrow" />
      </a>
      <ChatBubble lang={lang} className="is-bar" />
    </div>
  );
}

/**
 * Opens the chat on the page. Floats at the bottom right on a wide screen; on a phone it sits next
 * to the logo and in the bar, so it never covers a button or the form.
 */
function ChatBubble({ lang, className }: { lang: PureSeaLang; className: string }) {
  const label = PURE_SEA_CHAT[lang].talk.label;
  return (
    <button
      type="button"
      className={`pz-chat ${className}`}
      onClick={() => openTalk({ source: "bubble" })}
      aria-label={label}
    >
      <span>{label}</span>
      <ChatMark />
    </button>
  );
}
