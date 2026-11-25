/**
 * Cookie banner (EU rules): nothing that tracks loads until the visitor chooses. Shown at the
 * first visit and again after 12 months; the footer link "Cookie settings" reopens it.
 * Also sends page views to GTM / Meta when the visitor moves between pages.
 */
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { privacyPath, useI18n } from "@/i18n";
import { onConsent, readConsent, saveConsent, type Consent } from "@/lib/consent";
import { applyConsent, trackPageView } from "@/lib/trackers";

export function ConsentBanner() {
  const { t, locale } = useI18n();
  const c = t.consent;
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(false);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const saved = readConsent();
    setConsent(saved);
    applyConsent(saved);
    if (!saved) setOpen(true);
    const off = onConsent((n) => {
      setConsent(n);
      applyConsent(n);
    });
    const reopen = () => {
      const now = readConsent();
      setAnalytics(!!now?.analytics);
      setMarketing(!!now?.marketing);
      setDetails(true);
      setOpen(true);
    };
    window.addEventListener("ge:consent-open", reopen);
    return () => {
      off();
      window.removeEventListener("ge:consent-open", reopen);
    };
  }, []);

  // Page views between pages (the first one is sent by the trackers themselves).
  const [first, setFirst] = useState(true);
  useEffect(() => {
    if (first) return setFirst(false);
    trackPageView(path, consent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  if (!open) return null;
  const choose = (a: boolean, m: boolean) => {
    saveConsent({ analytics: a, marketing: m });
    setOpen(false);
    setDetails(false);
  };

  return (
    <div className="cookie-banner" role="dialog" aria-modal="false" aria-labelledby="cookie-title">
      <div className="cookie-inner">
        <div className="cookie-text">
          <h2 id="cookie-title">{c.title}</h2>
          <p>
            {c.text}{" "}
            <a href={privacyPath(locale.code)} className="cookie-more">
              {t.legal.privacy}
            </a>
          </p>
        </div>
        {details && (
          <ul className="cookie-cats">
            <li>
              <label>
                <input type="checkbox" checked disabled />
                <span>
                  <strong>{c.catNecessary}</strong> {c.catNecessaryText}
                </span>
              </label>
            </li>
            <li>
              <label>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                />
                <span>
                  <strong>{c.catAnalytics}</strong> {c.catAnalyticsText}
                </span>
              </label>
            </li>
            <li>
              <label>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                />
                <span>
                  <strong>{c.catMarketing}</strong> {c.catMarketingText}
                </span>
              </label>
            </li>
          </ul>
        )}
        <div className="cookie-actions">
          {details ? (
            <button
              type="button"
              className="btn btn-line"
              onClick={() => choose(analytics, marketing)}
            >
              {c.save}
            </button>
          ) : (
            <button type="button" className="cookie-link" onClick={() => setDetails(true)}>
              {c.settings}
            </button>
          )}
          <button type="button" className="btn btn-line" onClick={() => choose(false, false)}>
            {c.necessary}
          </button>
          <button type="button" className="btn btn-gold" onClick={() => choose(true, true)}>
            {c.accept}
          </button>
        </div>
      </div>
    </div>
  );
}
