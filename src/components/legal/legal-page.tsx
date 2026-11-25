/**
 * Legal information (replaces the old biv-legale-informatie.gold-estates.com) and the
 * certification badges (BIV, API RAICV, RERA). Company facts: docs/bedrijfsgegevens.md.
 */
import { dictionaries, legalPath, localeHome, useI18n, type Locale } from "@/i18n";
import { openConsentSettings } from "@/lib/consent";
import { usePhone } from "@/lib/phone";
import { languageLinks, shareMeta } from "@/lib/seo";

export const LEGAL = {
  tradeName: "Gold Estates International Investments",
  website: "gold-estates.com",
  email: "info@gold-estates.com",
  spain: {
    company: "Costa Blanca Flamenca SL",
    cif: "B-42544759",
    address: ["Calle Valentia 7", "03570 La Vila Joiosa (Alicante)"],
    raicv: "3400",
  },
  belgium: {
    biv: "509647",
    kbo: "0839.481.946",
    vat: "BE0839.481.946",
    supervisor: [
      "Beroepsinstituut van Vastgoedmakelaars (BIV)",
      "Luxemburgstraat 16 B, 1000 Brussel",
    ],
    supervisorContact: "+32 2 505 38 50 · info@biv.be",
    insurer: "AXA Belgium",
    policy: "730.390.160",
    ethicsUrl: "https://www.biv.be",
  },
  dubai: {
    company: "E S T E Properties L.L.C",
    licence: "1030116",
    orn: "29201",
    address: ["Office 1-345, Bin Dasmal Building 1", "Al Quoz Industrial First, Dubai"],
    supervisor: ["Real Estate Regulatory Agency (RERA)", "Dubai Land Department"],
  },
} as const;

/** The three certifications as badges, in the style of the professional seals. */
export function Certifications({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const { t, locale } = useI18n();
  const l = t.legal;
  const href = legalPath(locale.code);
  const badges = [
    {
      mark: "BIV",
      sub: `BIV ${LEGAL.belgium.biv}`,
      label: l.badgeBiv,
      country: t.countries.belgium,
    },
    { mark: "api", sub: `RAICV ${LEGAL.spain.raicv}`, label: l.badgeApi, country: t.countries.es },
    { mark: "RERA", sub: `ORN ${LEGAL.dubai.orn}`, label: l.badgeRera, country: t.countries.ae },
  ];
  return (
    <ul className={`certs certs-${variant}`} aria-label={l.certified}>
      {badges.map((b) => (
        <li key={b.mark}>
          <a className="cert" href={href}>
            <span className="cert-seal">
              <span className={`cert-mark${b.mark === "api" ? " is-api" : ""}`}>{b.mark}</span>
              <span className="cert-num num">{b.sub}</span>
            </span>
            <span className="cert-text">
              <span className="cert-label">{b.label}</span>
              <span className="cert-country">{b.country}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function legalHead(code: Locale) {
  const l = dictionaries[code].legal;
  const title = `${l.title} | Gold Estates`;
  return {
    meta: [
      { title },
      { name: "description", content: l.intro },
      ...shareMeta({ code, title, description: l.intro, path: legalPath(code) }),
    ],
    links: languageLinks(code, legalPath),
  };
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="legal-row">
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function LegalView() {
  const { t, locale } = useI18n();
  const l = t.legal;
  const phone = usePhone();
  return (
    <main id="top" className="legal-page wrap">
      <header className="legal-head">
        <h1>{l.title}</h1>
        <p className="listings-intro">{l.intro}</p>
      </header>
      <Certifications variant="light" />

      <section className="legal-block" aria-labelledby="legal-identity">
        <h2 id="legal-identity">{l.identity}</h2>
        <dl>
          <Row k={l.tradeName}>{LEGAL.tradeName}</Row>
          <Row k={l.website}>
            <a href={localeHome(locale.code)}>{LEGAL.website}</a>
          </Row>
          <Row k={l.email}>
            <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
          </Row>
          <Row k={l.phone}>
            <a href={phone.href}>{phone.display}</a>
          </Row>
        </dl>
      </section>

      <section className="legal-block" aria-labelledby="legal-es">
        <h2 id="legal-es">{l.spain}</h2>
        <dl>
          <Row k={l.company}>{LEGAL.spain.company}</Row>
          <Row k={l.cif}>{LEGAL.spain.cif}</Row>
          <Row k={l.address}>
            {LEGAL.spain.address.join(", ")}, {t.countries.es}
          </Row>
          <Row k={l.certification}>
            <strong>RAICV {LEGAL.spain.raicv}</strong> · {l.raicvText}
          </Row>
        </dl>
      </section>

      <section className="legal-block" aria-labelledby="legal-be">
        <h2 id="legal-be">{l.belgium}</h2>
        <dl>
          <Row k={l.professionalTitle}>{l.titleBiv}</Row>
          <Row k={l.bivNumber}>
            <strong>{LEGAL.belgium.biv}</strong>
          </Row>
          <Row k={l.country}>{t.countries.belgium}</Row>
          <Row k={l.kbo}>{LEGAL.belgium.kbo}</Row>
          <Row k={l.vat}>{LEGAL.belgium.vat}</Row>
          <Row k={l.supervisor}>
            {LEGAL.belgium.supervisor.join(", ")} · {LEGAL.belgium.supervisorContact}
          </Row>
          <Row k={l.insurance}>
            {l.insurer}: {LEGAL.belgium.insurer} · {l.policy}: {LEGAL.belgium.policy}
          </Row>
          <Row k={l.ethics}>
            {l.ethicsText}{" "}
            <a href={LEGAL.belgium.ethicsUrl} target="_blank" rel="noopener noreferrer">
              {l.ethicsLink}
            </a>
          </Row>
        </dl>
      </section>

      <section className="legal-block" aria-labelledby="legal-ae">
        <h2 id="legal-ae">{l.dubai}</h2>
        <dl>
          <Row k={l.company}>{LEGAL.dubai.company}</Row>
          <Row k={l.licence}>{LEGAL.dubai.licence}</Row>
          <Row k={l.orn}>
            <strong>{LEGAL.dubai.orn}</strong>
          </Row>
          <Row k={l.activity}>{l.activityText}</Row>
          <Row k={l.address}>
            {LEGAL.dubai.address.join(", ")}, {t.footer.uae}
          </Row>
          <Row k={l.supervisor}>{LEGAL.dubai.supervisor.join(", ")}</Row>
          <Row k={l.certification}>{l.reraAgent}</Row>
        </dl>
      </section>

      <section className="legal-block" aria-labelledby="legal-privacy">
        <h2 id="legal-privacy">{l.privacy}</h2>
        <p>{l.privacyText}</p>
        <button type="button" className="btn btn-line" onClick={openConsentSettings}>
          {l.cookieButton}
        </button>
      </section>
    </main>
  );
}
