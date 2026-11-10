import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { contact, testimonials, type Country } from "@/data/gold-estates";
import { useReveal } from "@/hooks/use-departures";
import { searchActions, useSearch } from "@/lib/search-store";

/* ---------- Spain & Dubai: "To live." / "To grow." ---------- */

const jobs: Array<{
  dest: Country;
  tag: string;
  img: string;
  alt: string;
  verb: string;
  text: string;
  facts: Array<[string, string]>;
  cta: string;
}> = [
  {
    dest: "es",
    tag: "Spain",
    img: "https://gold-estates.com/media/images/banner/banner_4.jpeg",
    alt: "Sea-view apartments on the Costa Blanca",
    verb: "live",
    text: "A second home in the sun, a longer stay, or a place to retire. We sell new build and resale, develop our own projects and build villas à la carte.",
    facts: [
      ["Regions", "Costa Blanca, Costa del Sol, Costa Cálida, Tenerife"],
      ["Best season", "All year"],
      ["From Brussels", "≈ 2 h 20"],
    ],
    cta: "Homes in Spain",
  },
  {
    dest: "ae",
    tag: "Dubai",
    img: "https://images.unsplash.com/photo-1518684079-3c830dcef090?w=1600&q=80&auto=format&fit=crop",
    alt: "Dubai Marina towers by the water",
    verb: "grow",
    text: "New developments with rental potential and winter sun. We select projects and guide you from reservation to handover, on site.",
    facts: [
      ["Regions", "Dubai Marina, Palm Jumeirah, Downtown, Dubai Hills"],
      ["Best season", "October to April"],
      ["From Brussels", "≈ 6 h 30"],
    ],
    cta: "Homes in Dubai",
  },
];

function Job({ job }: { job: (typeof jobs)[number] }) {
  const ref = useReveal<HTMLElement>();
  return (
    <article className="job reveal" ref={ref}>
      <div className="job-media">
        <img src={job.img} alt={job.alt} loading="lazy" />
        <span className="tag">{job.tag}</span>
      </div>
      <div className="job-body">
        <h3>
          To <b>{job.verb}</b>.
        </h3>
        <p>{job.text}</p>
        <ul className="facts">
          {job.facts.map(([k, v]) => (
            <li key={k}>
              <span>{k}</span>
              <span className={k === "From Brussels" ? "num" : undefined}>{v}</span>
            </li>
          ))}
        </ul>
        <a className="btn btn-ink" href="#results" onClick={() => searchActions.browse(job.dest)}>
          {job.cta} <Icon name="arrow" />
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
  const ref = useReveal<HTMLDivElement>();
  return (
    <section className="builder wrap" id="builder">
      <div className="builder-grid reveal" ref={ref}>
        <h2>
          We don’t just sell houses. <b>We build them.</b>
        </h2>
        <p>
          Twenty-five years of building experience and twenty years of project development. So we
          can tell you what is behind the walls, not only what is on the photos.
        </p>
        <div className="roles">
          <div>
            <strong>Project development</strong>
            <span>Our own residential projects</span>
          </div>
          <div>
            <strong>General contracting</strong>
            <span>Villas à la carte, Benissa to Estepona</span>
          </div>
          <div>
            <strong>Real estate</strong>
            <span>New build and resale, Spain and Dubai</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Testimonial ---------- */

export function Voice() {
  const [i, setI] = useState(0);
  const t = testimonials[i] ?? testimonials[0]!;
  const go = (d: number) => setI((v) => (v + d + testimonials.length) % testimonials.length);
  return (
    <section className="voice" id="voices" aria-label="What clients say">
      <img
        src="/assets/review-beach.jpg"
        alt="A woman sitting on a stone bench on the promenade, looking out over the sea"
        loading="lazy"
      />
      <div className="voice-card">
        <blockquote>{t.quote}</blockquote>
        <cite>
          <strong>{t.name}</strong>
          <span>{t.place}</span>
        </cite>
        <div className="voice-nav">
          <button type="button" aria-label="Previous testimonial" onClick={() => go(-1)}>
            <Icon name="left" />
          </button>
          <button type="button" aria-label="Next testimonial" onClick={() => go(1)}>
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- Contact ---------- */

export function Talk() {
  const message = useSearch((s) => s.message);
  const [status, setStatus] = useState("");

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const missing = [...form.querySelectorAll<HTMLInputElement>("[required]")].find((el) =>
      el.type === "checkbox" ? !el.checked : !el.value.trim() || !el.checkValidity(),
    );
    if (missing) {
      setStatus(
        missing.type === "checkbox"
          ? "Please tick the consent box so we may contact you."
          : missing.type === "email"
            ? "That email address looks incomplete."
            : "Please fill in your name.",
      );
      missing.focus();
      return;
    }
    // TODO: send to the CRM (HighLevel contact + opportunity) through a server function.
    setStatus("Thank you. An advisor will contact you within one working day.");
    form.reset();
    searchActions.setMessage("");
  };

  return (
    <section className="talk" id="talk">
      <div className="wrap talk-grid">
        <div>
          <h2>
            Let’s <b>talk</b>.
          </h2>
          <p className="talk-lead">
            Tell us what you have in mind. An advisor who knows both markets gets back to you within
            one working day, in Dutch, French or English.
          </p>
          <div className="vip">
            <span className="label">VIP service, 24/7</span>
            <a className="num" href={contact.vipPhoneHref}>
              {contact.vipPhone}
            </a>
            <small>
              Or email <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </small>
          </div>
        </div>
        <form className="talk-form" noValidate onSubmit={onSubmit}>
          <div className="f">
            <span>Interested in</span>
            <div className="f-interest" role="group" aria-label="Interest">
              <label>
                <input type="radio" name="interest" value="es" />
                <span>Spain</span>
              </label>
              <label>
                <input type="radio" name="interest" value="ae" />
                <span>Dubai</span>
              </label>
              <label>
                <input type="radio" name="interest" value="both" defaultChecked />
                <span>Both</span>
              </label>
            </div>
          </div>
          <label className="f">
            <span>Name</span>
            <input name="name" required autoComplete="name" />
          </label>
          <label className="f">
            <span>Email</span>
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label className="f">
            <span>Phone</span>
            <input name="phone" type="tel" autoComplete="tel" />
          </label>
          <label className="f">
            <span>Looking for</span>
            <textarea
              name="msg"
              placeholder="Budget, region, timing… anything helps."
              value={message}
              onChange={(e) => searchActions.setMessage(e.target.value)}
            />
          </label>
          <label className="consent">
            <input type="checkbox" required /> I agree that Gold Estates contacts me about my
            request and processes my details under the privacy policy.
          </label>
          <div className="form-foot">
            <p className="form-status" role="status">
              {status}
            </p>
            <button className="btn btn-gold" type="submit">
              Send my request <Icon name="arrow" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

/* ---------- Sticky call-to-action on mobile ---------- */

export function MobileCta() {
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
        Let’s talk
      </a>
      <a className="btn btn-ink" href={contact.vipPhoneHref} aria-label="Call the VIP line">
        <Icon name="phone" />
      </a>
    </div>
  );
}
