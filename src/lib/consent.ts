/**
 * Cookie consent: what the visitor allowed (stored in their browser for 12 months).
 * - necessary: always (the site's own working, favourites, language choice, spam check)
 * - analytics: statistics (Google Tag Manager / GA4)
 * - marketing: advertising and visitor tracking (Meta pixel, Salespanel, XMS datahub, Google Ads)
 * Trackers load only after consent (src/lib/trackers.ts). The banner: src/components/consent-banner.tsx.
 */
export interface Consent {
  analytics: boolean;
  marketing: boolean;
  /** When the choice was made (ISO); asked again after 12 months. */
  at: string;
}

const KEY = "ge_consent";
const MAX_AGE_MS = 365 * 864e5;
type Listener = (c: Consent | null) => void;
const listeners = new Set<Listener>();
/** The choice of this visit, for browsers that block storage. */
let current: Consent | null = null;

export function readConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return current;
    const c = JSON.parse(raw) as Consent;
    if (!c.at || Date.now() - new Date(c.at).getTime() > MAX_AGE_MS) return null;
    return { analytics: !!c.analytics, marketing: !!c.marketing, at: c.at };
  } catch {
    return current;
  }
}

export function saveConsent(choice: { analytics: boolean; marketing: boolean }) {
  const c: Consent = { ...choice, at: new Date().toISOString() };
  current = c;
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // Storage blocked: the choice holds for this visit only.
  }
  listeners.forEach((l) => l(c));
}

export function onConsent(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Opens the banner again (footer link "Cookie settings"). */
export function openConsentSettings() {
  window.dispatchEvent(new CustomEvent("ge:consent-open"));
}
