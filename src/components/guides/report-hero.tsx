import { Icon } from "@/components/icons";
import { team } from "@/data/gold-estates";
import type { ReportLanding } from "@/lib/reports.server";

/**
 * Landing page on top of a market report ("Marktbarometer", src/lib/reports.server.ts): the
 * hook, three key figures with their source, the report as a book, what is in it and the
 * specialist who answers questions. For the campaigns (Dutch).
 */
export function ReportHero({
  report,
  title,
  image,
  onDownload,
  canDownload,
}: {
  report: ReportLanding;
  title: string;
  image: string;
  onDownload: () => void;
  canDownload: boolean;
}) {
  const who = team.find((m) => m.id === report.specialist.team);
  const first = report.specialist.name.split(" ")[0];
  return (
    <>
      <section className="report-hero" aria-labelledby="report-headline">
        <div className="wrap report-hero-grid">
          <div>
            <p className="report-edition">Marktbarometer · editie {report.edition}</p>
            <p id="report-headline" className="report-headline">
              {report.headline}
            </p>
            <dl className="report-stats">
              {report.key_stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.value}</dt>
                  <dd>
                    {s.label}
                    <small>{s.source}</small>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="report-actions">
              {canDownload ? (
                <button type="button" className="btn btn-gold" onClick={onDownload}>
                  Download de marktbarometer <Icon name="arrow" />
                </button>
              ) : (
                <a className="btn" href="#lees">
                  Lees de marktbarometer
                </a>
              )}
              <a className="report-read" href="#lees">
                Of lees online <Icon name="arrow" />
              </a>
            </div>
          </div>
          <button
            type="button"
            className="book-cover book-cover-lg report-book"
            onClick={canDownload ? onDownload : undefined}
            aria-label={title}
          >
            {image && <img src={image} alt="" fetchPriority="high" />}
            <span className="book-title">
              Marktbarometer {report.key.endsWith("dubai") ? "Dubai" : "Spanje"}
              <br />
              <small>{report.edition}</small>
            </span>
            <span className="book-brand">Gold Estates</span>
          </button>
        </div>
      </section>
      <section className="report-more wrap">
        <div>
          <h2 className="label">In dit rapport</h2>
          <ol className="report-contents">
            {report.contents.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </div>
        <aside className="report-person" aria-label="Je specialist">
          {who && <img src={who.photo} alt="" width={96} height={96} loading="lazy" />}
          <div>
            <p className="label">Je specialist</p>
            <p className="report-person-name">{report.specialist.name}</p>
            <p className="report-person-role">{report.specialist.role}</p>
            <p>{report.specialist.text}</p>
            {canDownload && (
              <button type="button" className="report-person-cta" onClick={onDownload}>
                Download de marktbarometer en stel je vraag aan {first} <Icon name="arrow" />
              </button>
            )}
            <p className="report-licence">{report.licence}</p>
          </div>
        </aside>
      </section>
      {report.market === "es" && (
        <figure className="report-map wrap">
          <img
            src="/assets/maps/spain-coast.svg"
            alt="Kaart van de Spaanse kust: Costa Blanca, Costa Cálida, Costa de Almería, Costa del Sol en Tenerife"
            width={1600}
            height={1180}
            loading="lazy"
          />
          <figcaption>
            Van Dénia tot Sotogrande, en Tenerife: de regio's en plaatsen in deze marktbarometer.
          </figcaption>
        </figure>
      )}
      {report.other && (
        <aside className="report-other wrap">
          <div>
            <p className="label">
              Ook interesse in {report.other.market === "ae" ? "Dubai" : "Spanje"}?
            </p>
            <p className="report-other-title">
              Marktbarometer {report.other.market === "ae" ? "Dubai" : "Spanje"} ·{" "}
              {report.other.edition}
            </p>
            <ul>
              {report.other.key_stats.map((s) => (
                <li key={s.label}>
                  <b>{s.value}</b> {s.label}
                </li>
              ))}
            </ul>
          </div>
          <a
            className="btn"
            href={`/nl/gidsen/${report.other.market === "ae" ? "marktbarometer-dubai" : "marktbarometer-spanje"}`}
          >
            Bekijk de marktbarometer {report.other.market === "ae" ? "Dubai" : "Spanje"}{" "}
            <Icon name="arrow" />
          </a>
        </aside>
      )}
    </>
  );
}
