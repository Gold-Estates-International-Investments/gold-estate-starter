import { useEffect, useState } from "react";
import {
  blogPath,
  legalPath,
  listingsPath,
  privacyPath,
  projectsPath,
  teamPath,
  useI18n,
} from "@/i18n";
import { areasPath, REGIONS, regionPath } from "@/lib/areas";
import { openConsentSettings } from "@/lib/consent";
import { Certifications } from "@/components/legal/legal-page";
import { GuideLinks } from "@/components/guides/guides-page";
import { googleProfile, socialProfiles } from "@/data/gold-estates";
import { Stars } from "@/components/stars";

/** Simple outline marks of the networks (no brand colours), in the footer's own colour. */
function SocialIcon({ name }: { name: string }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "Facebook")
    return (
      <svg {...common}>
        <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z" />
      </svg>
    );
  if (name === "Instagram")
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    );
  if (name === "LinkedIn")
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.2 4.4 5 4.7" />
    </svg>
  );
}

/** Four random articles (other ones on every visit), and the link to all of them. */
function ArticleLinks() {
  const { t, locale } = useI18n();
  const [list, setList] = useState<Array<{ title: string; href: string }>>([]);
  useEffect(() => {
    let live = true;
    void import("@/lib/blog.functions")
      .then((m) => m.getRandomArticles({ data: { lang: locale.code, count: 4 } }))
      .then((r) => live && setList(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [locale.code]);
  return (
    <ul>
      {list.map((a) => (
        <li key={a.href}>
          <a href={a.href}>{a.title}</a>
        </li>
      ))}
      <li>
        <a href={blogPath(locale.code)}>{t.journal.all}</a>
      </li>
    </ul>
  );
}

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
              loading="lazy"
              decoding="async"
            />
            <p style={{ maxWidth: "34ch" }}>{t.footer.tagline}</p>
            <div className="foot-connect">
              <ul className="foot-social" aria-label="Social media">
                {socialProfiles.map((s) => (
                  <li key={s.name}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener me"
                      aria-label={s.name}
                      title={s.name}
                    >
                      <SocialIcon name={s.name} />
                    </a>
                  </li>
                ))}
              </ul>
              <a className="foot-reviews" href={googleProfile} target="_blank" rel="noopener">
                <Stars /> {t.voice.reviews}
              </a>
            </div>
          </div>
          <div>
            <p className="label">{t.footer.spainOffice}</p>
            <ul>
              <li>Calle Valentia 7</li>
              <li>03570 La Vila Joiosa</li>
              <li>Alicante</li>
            </ul>
          </div>
          <div>
            <p className="label">{t.footer.dubai}</p>
            <ul>
              <li>Office 1-345, Bin Dasmal Building 1</li>
              <li>Al Quoz Industrial First</li>
              <li>Dubai, {t.footer.uae}</li>
            </ul>
          </div>
          <div>
            <p className="label">{t.areas.nav}</p>
            <ul>
              {REGIONS.map((r) => (
                <li key={r.key}>
                  <a href={regionPath(locale.code, r)}>{r.name[locale.code]}</a>
                </li>
              ))}
              <li>
                <a href={areasPath(locale.code)}>{t.areas.nav}</a>
              </li>
              <li>
                <a href={listingsPath(locale.code)}>{t.nav.properties}</a>
              </li>
              <li>
                <a href={projectsPath(locale.code)}>{t.nav.projects}</a>
              </li>
            </ul>
          </div>
          <div>
            <p className="label">{t.footer.guides}</p>
            <GuideLinks />
          </div>
          <div>
            <p className="label">{t.journal.title}</p>
            <ArticleLinks />
          </div>
        </div>
        <Certifications />
        <div className="foot-base">
          <span>
            © {new Date().getFullYear()} Gold Estates International Investments ·{" "}
            <a href={teamPath(locale.code)}>{t.team.nav}</a> ·{" "}
            <a href={legalPath(locale.code)}>{t.legal.nav}</a> ·{" "}
            <a href={privacyPath(locale.code)}>{t.legal.privacy}</a> ·{" "}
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
