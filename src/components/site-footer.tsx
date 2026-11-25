import { legalPath, useI18n } from "@/i18n";
import { openConsentSettings } from "@/lib/consent";
import { Certifications } from "@/components/legal/legal-page";
import { GuideLinks } from "@/components/guides/guides-page";

export function SiteFooter() {
  const { t, locale } = useI18n();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <img
              className="foot-logo"
              src="/assets/logo-negative.svg"
              alt="Gold Estates International Investments"
              width={482}
              height={89}
            />
            <p style={{ maxWidth: "34ch" }}>{t.footer.tagline}</p>
          </div>
          <div>
            <h4 className="label">{t.footer.spainOffice}</h4>
            <ul>
              <li>Calle Valentia 7</li>
              <li>03570 La Vila Joiosa</li>
              <li>Alicante</li>
            </ul>
          </div>
          <div>
            <h4 className="label">{t.footer.dubai}</h4>
            <ul>
              <li>Office 1-345, Bin Dasmal Building 1</li>
              <li>Al Quoz Industrial First</li>
              <li>Dubai, {t.footer.uae}</li>
            </ul>
          </div>
          <div>
            <h4 className="label">{t.footer.guides}</h4>
            <GuideLinks />
          </div>
        </div>
        <Certifications />
        <div className="foot-base">
          <span>
            © {new Date().getFullYear()} Gold Estates International Investments ·{" "}
            <a href={legalPath(locale.code)}>{t.legal.nav}</a> ·{" "}
            <a href={`${legalPath(locale.code)}#legal-privacy`}>{t.legal.privacy}</a> ·{" "}
            <button type="button" className="foot-consent" onClick={openConsentSettings}>
              {t.consent.link}
            </button>
          </span>
          <span>{t.footer.design}</span>
        </div>
      </div>
    </footer>
  );
}
