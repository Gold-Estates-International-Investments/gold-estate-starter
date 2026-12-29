import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { useEffect, useState, type FormEvent } from "react";
import { Stars } from "@/components/stars";
import { Icon } from "@/components/icons";
import { contact, team, testimonials, type Country, googleProfile } from "@/data/gold-estates";
import { usePhone } from "@/lib/phone";
import { useReveal } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { personPath } from "@/lib/people";
import { useBotGuard } from "@/lib/bot-guard";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { trackGenerateLead } from "@/lib/trackers";
import { searchActions, useSearch } from "@/lib/search-store";

/* ---------- Spain & Dubai: "To live." / "To invest." ---------- */

const jobs: Array<{ dest: Country; img: string; regions: string; flight: string }> = [
  {
    dest: "es",
    img: "/assets/site/banner_4.jpeg",
    regions: "Costa Blanca, Costa del Sol, Costa Cálida, Tenerife",
    flight: "≈ 2 h 20",
  },
  {
    dest: "ae",
    img: "/assets/dubai-marina.jpg",
    regions: "Dubai Marina, Palm Jumeirah, Downtown, Dubai Hills",
    flight: "≈ 6 h 30",
  },
];

function Job({ job }: { job: (typeof jobs)[number] }) {
  const { t } = useI18n();
  const copy = t.jobs[job.dest];
  const ref = useReveal<HTMLElement>();
  return (
    <article className="job reveal" ref={ref}>
      <div className="job-media">
        <img src={job.img} alt={copy.alt} loading="lazy" />
        <span className="tag">{t.countries[job.dest]}</span>
      </div>
      <div className="job-body">
        <h3>
          {copy.before} <b>{copy.verb}</b>
          {copy.after}
        </h3>
        <p>{copy.text}</p>
        <ul className="facts">
          <li>
            <span>{t.jobs.regions}</span>
            <span>{job.regions}</span>
          </li>
          <li>
            <span>{t.jobs.season}</span>
            <span>{copy.season}</span>
          </li>
          <li>
            <span>{t.jobs.fromBrussels}</span>
            <span className="num">{job.flight}</span>
          </li>
        </ul>
        <a className="btn btn-ink" href="#results" onClick={() => searchActions.browse(job.dest)}>
          {copy.cta} <Icon name="arrow" />
        </a>
      </div>
    </article>
  );
}

export function Jobs() {
  return (
    <section className="jobs" id="why">
      {jobs.map((job) => (
        <Job key={job.dest} job={job} />
      ))}
    </section>
  );
}

/* ---------- We build them ---------- */

export function Builder() {
  const { t } = useI18n();
  const ref = useReveal<HTMLDivElement>();
  return (
    <section className="builder wrap" id="builder">
      <div className="builder-grid reveal" ref={ref}>
        <h2>
          {t.builder.titleA} <b>{t.builder.titleB}</b>
        </h2>
        <p>{t.builder.text}</p>
        <div className="roles">
          {t.builder.roles.map((r) => (
            <div key={r.title}>
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Testimonial ---------- */

export function Voice() {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const person = testimonials[i] ?? testimonials[0]!;
  const quote = t.voice.quotes[i] ?? person.quote;
  const go = (d: number) => setI((v) => (v + d + testimonials.length) % testimonials.length);
  return (
    <section className="voice" id="voices" aria-label={t.voice.aria}>
      <img src="/assets/review-beach.jpg" alt={t.voice.alt} loading="lazy" />
      <div className="voice-card">
        <blockquote>{quote}</blockquote>
        <cite>
          <strong>{person.name}</strong>
          <span>
            {person.town}, {t.countries.belgium}
          </span>
        </cite>
        <a className="voice-reviews" href={googleProfile} target="_blank" rel="noopener">
          <Stars /> {t.voice.reviews} <Icon name="arrow" />
        </a>
        <div className="voice-nav">
          <button type="button" aria-label={t.voice.prev} onClick={() => go(-1)}>
            <Icon name="left" />
          </button>
          <button type="button" aria-label={t.voice.next} onClick={() => go(1)}>
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- Team ---------- */

/** Open Sans Light has no kerning for "Te"/"Ta"/"To": pull the T a little closer by hand. */
function kernT(text: string) {
  return text.split(/(T(?=[aeoy]))/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="kern-t">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** The team: a section on the homepage, the main content (with an h1) on the team page. */
export function Team({ page = false }: { page?: boolean }) {
  const { t, locale } = useI18n();
  const ref = useReveal<HTMLUListElement>();
  const Heading = page ? "h1" : "h2";
  return (
    <section className="team wrap" id="team" aria-labelledby="team-title">
      <div className="results-bar">
        <Heading id="team-title">{kernT(t.team.title)}</Heading>
        <p>{t.team.intro}</p>
      </div>
      <ul className="team-grid reveal" ref={ref}>
        {team.map((m) => (
          <li key={m.id} className="team-card" id={page ? m.slug : undefined}>
            <figure>
              <img
                src={m.photo}
                alt={m.name}
                width={520}
                height={520}
                loading="lazy"
                decoding="async"
              />
            </figure>
            <div className="team-meta">
              <span className="label">{t.team.markets[m.market]}</span>
              {page ? (
                <h2 className="team-name">{m.name}</h2>
              ) : (
                <a className="team-name" href={personPath(locale.code, m)}>
                  {m.name}
                </a>
              )}
              <span>{t.team.roles[m.id]}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Contact ---------- */

export function Talk() {
  const phone = usePhone();
  const { t, locale } = useI18n();
  const message = useSearch((s) => s.message);
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  // Sent: the form makes way for a large thank-you, with a button to send another one.
  const [done, setDone] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();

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
    const lead = {
      name: [data.get("first"), data.get("last")]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(" "),
      firstName: String(data.get("first") ?? "").trim(),
      lastName: String(data.get("last") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      interest: String(data.get("interest") ?? "both") as "es" | "ae" | "both",
      message: String(data.get("msg") ?? "").trim(),
      language: locale.code,
      // Hidden from the visitor; helps XMS Messenger show where the lead is right now.
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      // Honeypot: hidden from people, often filled in by spam bots. The server ignores such leads.
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      // Counted on the server (PMS → Aanvragen & beveiliging); never reaches the CRM.
      void sendLead({ data: { ...lead, form: "contact", ...leadContext() } }).catch(() => {});
      setStatus("");
      form.reset();
      setDone(true);
      return;
    }
    setSending(true);
    setStatus(t.talk.sending);
    const ask = await askCountryCode(lead.phone, locale.code);
    if (ask) {
      setSending(false);
      setStatus(ask);
      form.querySelector<HTMLInputElement>("input[type=tel]")?.focus();
      return;
    }
    try {
      const proof = await guard.proof();
      const result = await sendLead({
        data: { ...lead, ...proof, form: "contact", ...leadContext(), ...behaviourFields() },
      });
      guard.reset();
      if (result.ok) rememberVisitor((result as { visitor?: string }).visitor);
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      trackLeadSubmission(withStoredPhone(lead, result));
      trackGenerateLead({ form: "contact", language: locale.code, track: result.track });
      setStatus("");
      form.reset();
      searchActions.setMessage("");
      setDone(true);
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="talk" id="talk">
      <div className="wrap talk-grid">
        <div>
          <h2>
            {t.talk.titleA && `${t.talk.titleA} `}
            <b>{t.talk.titleB}</b>.
          </h2>
          <p className="talk-lead">{t.talk.lead}</p>
          <div className="vip">
            <span className="label">{t.contact.vipLabel}</span>
            <a className="num" href={phone.href}>
              {phone.display}
            </a>
            <small>
              {t.contact.orEmail} <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </small>
          </div>
        </div>
        {done && (
          <div className="form-done" role="status">
            <p className="form-done-text">{t.talk.thanks}</p>
            <button type="button" className="btn btn-line" onClick={() => setDone(false)}>
              {t.talk.again} <Icon name="arrow" />
            </button>
          </div>
        )}
        {/* Hidden, not removed, after sending: the spam check (Turnstile) keeps working. */}
        <form
          className="talk-form"
          noValidate
          onSubmit={onSubmit}
          aria-busy={sending}
          hidden={done}
        >
          <label className="hp-field" aria-hidden="true">
            Website
            <input name="website" type="text" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="f">
            <span>{t.talk.interest}</span>
            <div className="f-interest" role="group" aria-label={t.talk.interest}>
              <label>
                <input type="radio" name="interest" value="es" />
                <span>{t.countries.es}</span>
              </label>
              <label>
                <input type="radio" name="interest" value="ae" />
                <span>{t.countries.ae}</span>
              </label>
              <label>
                <input type="radio" name="interest" value="both" defaultChecked />
                <span>{t.hero.both}</span>
              </label>
            </div>
          </div>
          <div className="f-pair">
            <label className="f">
              <span>{t.detail.firstName}*</span>
              <input name="first" required autoComplete="given-name" />
            </label>
            <label className="f">
              <span>{t.detail.lastName}*</span>
              <input name="last" required autoComplete="family-name" />
            </label>
          </div>
          <label className="f">
            <span>{t.talk.email}*</span>
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label className="f">
            <span>{t.talk.phone}*</span>
            <input
              name="phone"
              type="tel"
              required
              pattern="[^0-9]*([0-9][^0-9]*){8,}"
              autoComplete="tel"
            />
          </label>
          <label className="f">
            <span>{t.talk.lookingFor}</span>
            <textarea
              name="msg"
              placeholder={t.talk.placeholder}
              value={message}
              onChange={(e) => searchActions.setMessage(e.target.value)}
            />
          </label>
          <label className="consent">
            <input type="checkbox" required /> <ConsentText />
          </label>
          {/* Only shown when Cloudflare asks for a click: right above the send button. */}
          {guard.widget}
          <div className="form-foot">
            <p className="form-status" role="status">
              {status}
            </p>
            <button className="btn btn-gold" type="submit" disabled={sending}>
              {sending ? t.talk.sending : t.talk.send} <Icon name="arrow" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

/* ---------- Sticky call-to-action on mobile ---------- */

export function MobileCta() {
  const phone = usePhone();
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () =>
      setShow(
        window.scrollY > window.innerHeight * 0.8 &&
          window.scrollY < document.body.scrollHeight - window.innerHeight * 1.6,
      );
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className={`mobile-cta${show ? " show" : ""}`}>
      <a className="btn btn-gold" href="#talk">
        {t.nav.letsTalk}
      </a>
      <a className="btn btn-ink" href={phone.href} aria-label={t.contact.callVip}>
        <Icon name="phone" />
      </a>
    </div>
  );
}
