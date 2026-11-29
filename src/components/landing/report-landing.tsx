import { Icon } from "@/components/icons";
import { Stars } from "@/components/stars";
import { GuideLeadForm } from "@/components/guides/guide-download";
import { googleProfile, team, testimonials } from "@/data/gold-estates";
import { legalPath, localeHome, privacyPath, useI18n } from "@/i18n";
import type { GuideDetail } from "@/lib/guides.server";
import type { ReportLanding } from "@/lib/reports.server";

/**
 * Campaign landing page of a market report (/nl/lp/marktbarometer-…): light, a lot of white,
 * black and gold. No menu: the hook and the key figures on the left, the form at once on the
 * right; then what is in it, the specialist, what clients say, our licences and the form again.
 */
export function ReportLandingView({ g }: { g: GuideDetail & { report?: ReportLanding | null } }) {
  const { t, locale } = useI18n();
  const r = g.report!;
  const place = r.market === "ae" ? "Dubai" : "Spanje";
  const who = team.find((m) => m.id === r.specialist.team);
  const first = r.specialist.name.split(" ")[0];
  const lists = r.contents.length - 2;
  const title = `Marktbarometer ${place} ${r.edition}`;
  return (
    <div className="lp">
      <header className="lp-top">
        <div className="lp-wrap lp-top-row">
          <a href={localeHome(locale.code)} aria-label="Gold Estates">
            <img src="/assets/logo-positive.svg" alt="Gold Estates" width={200} height={37} />
          </a>
          <span className="lp-top-note">Gratis pdf · in het Nederlands</span>
        </div>
      </header>

      <main>
        <section className="lp-hero lp-wrap">
          <div className="lp-hero-text">
            <p className="lp-kicker">
              Marktbarometer {place} · editie {r.edition}
            </p>
            <h1>{r.headline}</h1>
            <p className="lp-lead">
              De markt van {place} in {lists} lijsten met cijfers en hun bron, plus twee checklists
              voor je aankoop. Helder uitgelegd, in het Nederlands.
            </p>
            <dl className="lp-stats">
              {r.key_stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.value}</dt>
                  <dd>
                    {s.label}
                    <small>{s.source}</small>
                  </dd>
                </div>
              ))}
            </dl>
            <a className="lp-google" href={googleProfile} target="_blank" rel="noopener">
              <Stars /> {t.voice.reviews} <Icon name="arrow" />
            </a>
          </div>

          <aside className="lp-form" id="formulier" aria-labelledby="lp-form-title">
            <div className="lp-form-head">
              <div className="lp-book" aria-hidden="true">
                {g.image && <img src={g.image} alt="" />}
                <span>
                  Marktbarometer
                  <br />
                  {place}
                </span>
              </div>
              <div>
                <h2 id="lp-form-title">Download gratis de Marktbarometer {place}</h2>
                <ul>
                  <li>
                    <Icon name="check" /> {lists} lijsten met cijfers en bron
                  </li>
                  <li>
                    <Icon name="check" /> Tien vragen voor de ontwikkelaar
                  </li>
                  <li>
                    <Icon name="check" /> Tien tips voor je bezoek
                  </li>
                </ul>
              </div>
            </div>
            <GuideLeadForm guide={g} title={title} short submitLabel="Download de marktbarometer" />
            <p className="lp-form-note">Je krijgt de pdf meteen, en de link ook per mail.</p>
          </aside>
        </section>

        <section className="lp-band">
          <div className="lp-wrap lp-two">
            <div>
              <p className="lp-kicker">In deze marktbarometer</p>
              <h2>Wat je erin leest</h2>
            </div>
            <ol className="lp-contents">
              {r.contents.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
          </div>
          {r.market === "es" && (
            <figure className="lp-wrap lp-map">
              <img
                src="/assets/maps/spain-coast.svg"
                alt="Kaart van de Spaanse kust met de regio's en plaatsen in de marktbarometer"
                width={1600}
                height={1180}
                loading="lazy"
              />
            </figure>
          )}
        </section>

        <section className="lp-wrap lp-person">
          {who && <img src={who.photo} alt="" width={160} height={160} loading="lazy" />}
          <div>
            <p className="lp-kicker">Je specialist</p>
            <h2>{r.specialist.name}</h2>
            <p className="lp-role">{r.specialist.role}</p>
            <p>{r.specialist.text}</p>
            <a className="btn btn-gold" href="#formulier">
              Download en stel je vraag aan {first} <Icon name="arrow" />
            </a>
          </div>
        </section>

        <section className="lp-band">
          <div className="lp-wrap">
            <p className="lp-kicker">Wat klanten zeggen</p>
            <div className="lp-quotes">
              {t.voice.quotes.map((q, i) => (
                <figure key={q}>
                  <blockquote>{q}</blockquote>
                  {testimonials[i] && (
                    <figcaption>
                      {testimonials[i].name}, {testimonials[i].town}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
            <a className="lp-google" href={googleProfile} target="_blank" rel="noopener">
              <Stars /> {t.voice.reviews} <Icon name="arrow" />
            </a>
          </div>
        </section>

        <section className="lp-wrap lp-trust" aria-label="Erkenningen">
          <div>
            <b>Erkend vastgoedmakelaar</b>
            <span>BIV 509647, België</span>
          </div>
          <div>
            <b>Dubai</b>
            <span>RERA ORN 29201 · vergunning 1030116</span>
          </div>
          <div>
            <b>Spanje</b>
            <span>API RAICV 3400, Comunitat Valenciana</span>
          </div>
          <div>
            <b>Kantoren</b>
            <span>La Vila Joiosa en Dubai</span>
          </div>
        </section>

        <section className="lp-wrap lp-end">
          <h2>Eerst de cijfers, dan pas kopen.</h2>
          <a className="btn btn-gold" href="#formulier">
            Download de Marktbarometer {place} <Icon name="arrow" />
          </a>
        </section>
      </main>

      <footer className="lp-foot lp-wrap">
        <span>© {new Date().getFullYear()} Gold Estates International Investments</span>
        <span>
          <a href={legalPath(locale.code)}>{t.legal.nav}</a> ·{" "}
          <a href={privacyPath(locale.code)}>{t.legal.privacy}</a>
        </span>
      </footer>
      <a className="lp-sticky btn btn-gold" href="#formulier">
        Download gratis <Icon name="arrow" />
      </a>
    </div>
  );
}
