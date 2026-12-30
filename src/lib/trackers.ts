/**
 * The tracking of the previous website, loaded only after consent (src/lib/consent.ts):
 *   statistics: Google Tag Manager GTM-5V2WVJ9K (GA4 and other tags live inside the container)
 *   marketing:  Meta pixels 1020831939830394 + 1045833471745308 (campaigns), Salespanel, XMS datahub (and Google Ads via GTM)
 * Google Consent Mode v2: Google tags get the visitor's choice before GTM loads, and an update
 * when the choice changes. Withdrawn consent: Google and Meta are told to stop; scripts that
 * already loaded stay until the next page load.
 */
import { airportShown } from "./airport";
import { readConsent, type Consent } from "./consent";

export const TRACKING = {
  gtm: "GTM-5V2WVJ9K",
  metaPixel: "1020831939830394",
  /** Dataset "GOAT | Gold Estates V1": the [PMS] Meta campaigns optimise on its Lead event. */
  metaPixelAds: "1045833471745308",
  salespanel: "df44a2a3-fc66-4f86-af73-a00bd28c39c4",
  xmsDatahub: "f34adf26-65df-43a8-b4a8-d6da06d0fcc5",
} as const;

type AnyFn = (...args: unknown[]) => void;
interface TrackingWindow {
  dataLayer?: unknown[];
  gtag?: AnyFn;
  fbq?: AnyFn & {
    callMethod?: AnyFn;
    queue?: unknown[];
    loaded?: boolean;
    version?: string;
    push?: AnyFn;
  };
  _fbq?: unknown;
  $salespanel?: unknown[];
  __sp?: string;
}
const w = () => window as unknown as TrackingWindow;
const loaded = new Set<string>();

function addScript(id: string, src: string) {
  if (loaded.has(id) || document.getElementById(id)) return;
  loaded.add(id);
  const s = document.createElement("script");
  s.id = id;
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function gtag(...args: unknown[]) {
  const win = w();
  win.dataLayer = win.dataLayer || [];
  // gtag() must push the arguments object itself.
  // eslint-disable-next-line prefer-rest-params
  win.dataLayer.push(arguments);
}

let defaultsSet = false;
function consentState(c: Consent | null) {
  const a = c?.analytics ? "granted" : "denied";
  const m = c?.marketing ? "granted" : "denied";
  return { analytics_storage: a, ad_storage: m, ad_user_data: m, ad_personalization: m };
}

function loadGtm() {
  const win = w();
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  addScript("ge-gtm", `https://www.googletagmanager.com/gtm.js?id=${TRACKING.gtm}`);
}

function loadMeta() {
  const win = w();
  if (!win.fbq) {
    const n = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args);
      else n.queue!.push(args);
    } as NonNullable<TrackingWindow["fbq"]>;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    win.fbq = n;
    if (!win._fbq) win._fbq = n;
    addScript("ge-meta", "https://connect.facebook.net/en_US/fbevents.js");
    n("init", TRACKING.metaPixel);
    n("init", TRACKING.metaPixelAds);
  }
  win.fbq!("consent", "grant");
  win.fbq!("track", "PageView");
}

function loadSalespanel() {
  const win = w();
  win.$salespanel = win.$salespanel || [];
  win.__sp = TRACKING.salespanel;
  addScript("ge-salespanel", `https://salespanel.io/src/js/${TRACKING.salespanel}/sp.js`);
}

function loadXmsDatahub() {
  addScript("ge-xms-datahub", `https://datahub.xms-marketing.com/c/${TRACKING.xmsDatahub}.js`);
}

/** Applies the visitor's choice: sets Consent Mode and loads what is allowed. */
export function applyConsent(c: Consent | null) {
  if (typeof window === "undefined") return;
  if (!defaultsSet) {
    defaultsSet = true;
    gtag("consent", "default", { ...consentState(null), wait_for_update: 500 });
  }
  if (!c) return;
  gtag("consent", "update", consentState(c));
  if (c.analytics || c.marketing) loadGtm();
  if (c.marketing) {
    loadMeta();
    loadSalespanel();
    loadXmsDatahub();
  } else if (w().fbq) {
    w().fbq!("consent", "revoke");
  }
}

/** Page view after an in-site navigation (the site does not reload between pages). */
export function trackPageView(path: string, c: Consent | null) {
  if (!c) return;
  const win = w();
  if ((c.analytics || c.marketing) && win.dataLayer)
    win.dataLayer.push({
      event: "virtual_pageview",
      page_path: path,
      page_title: document.title,
      // Departure airport shown to the visitor (src/lib/airport.ts), for segments.
      departure_airport: airportShown()?.code,
      departure_airport_chosen: airportShown()?.chosen,
    });
  if (c.marketing && win.fbq)
    win.fbq("track", "PageView", { departure_airport: airportShown()?.code });
}

/** GA4 name of each form (lead event parameter "form"). */
const GA_FORM: Record<string, string> = {
  contact: "contact",
  viewing: "viewing",
  favorites: "favorites",
  blog: "blog",
  woningalert: "woningalert",
  gids: "gids",
};

/** The kind of page a form was sent from, from its address (no personal data). */
export function pageType(pathname: string): string {
  const path = pathname.toLowerCase();
  if (/\/(lp|vragenlijst)\//.test(path)) return "landing";
  if (/\/(gidsen|guides|guias|ratgeber|poradniki)\//.test(path)) return "guide";
  if (/\/(aanbod|properties|biens|propiedades|immobilien|nieruchomosci)\//.test(path))
    return "property";
  if (/\/(projecten|projects|projets|proyectos|projekte|inwestycje)\//.test(path)) return "project";
  if (/\/(regios|regions|regiones|regionen|regiony)\//.test(path)) return "area";
  if (/\/blog\//.test(path)) return "blog";
  if (/^\/([a-z]{2}(-[a-z]{2})?)?\/?$/.test(path)) return "home";
  return "other";
}

const INTERNAL_KEY = "ge_internal";

/**
 * A browser of the team: someone who signed in to the PMS on it (src/lib/pms/auth.tsx). Its
 * form submissions are tests and never count as a GA4 conversion. Also "?internal=1" on any
 * page marks the browser (and "?internal=0" clears it), for a colleague without a PMS account.
 */
export function markInternalBrowser(on = true) {
  try {
    if (on) localStorage.setItem(INTERNAL_KEY, "1");
    else localStorage.removeItem(INTERNAL_KEY);
  } catch {
    // Private mode: nothing stored.
  }
}

export function isInternalBrowser(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("internal");
    if (q === "1" || q === "0") markInternalBrowser(q === "1");
    return localStorage.getItem(INTERNAL_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * GA4 "generate_lead" after a request the server accepted, through the dataLayer (GTM sends it
 * on to GA4). Only with consent for statistics; never a name, e-mail or phone number.
 */
export function trackGenerateLead(input: {
  form: string;
  language: string;
  propertyRef?: string | undefined;
  /** The server's verdict (lead.functions.ts "track"): false for tests, bots and double clicks. */
  track?: boolean | undefined;
}) {
  try {
    if (input.track === false || isInternalBrowser()) return;
    if (!readConsent()?.analytics) return;
    const win = w();
    win.dataLayer = win.dataLayer || [];
    win.dataLayer.push({
      event: "generate_lead",
      form: GA_FORM[input.form] ?? input.form,
      page_type: pageType(window.location.pathname),
      language: input.language,
      ...(input.propertyRef ? { property_ref: input.propertyRef.slice(0, 80) } : {}),
    });
  } catch {
    // Tracking never breaks a form.
  }
}

/**
 * A click that opens WhatsApp from a campaign page: "whatsapp_click" in the dataLayer and Meta's
 * "Contact" event. Only with consent, and never what the visitor wrote or picked.
 */
export function trackChat(
  source: string,
  event: "whatsapp_click" | "chat_start" = "whatsapp_click",
) {
  try {
    if (isInternalBrowser()) return;
    const consent = readConsent();
    const win = w();
    if (consent?.analytics) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({
        event,
        source,
        page_type: pageType(window.location.pathname),
      });
    }
    if (consent?.marketing) win.fbq?.("track", "Contact", { content_name: source });
  } catch {
    // Tracking never blocks the chat.
  }
}

const META_LEAD_KEY = "ge-meta-lead";

/** After an accepted form: this visitor is counted, a second form in this visit is no new Lead. */
export function markMetaLeadSent() {
  try {
    sessionStorage.setItem(META_LEAD_KEY, "1");
  } catch {
    // Private mode: a second form may count again.
  }
}

function metaLeadSent(): boolean {
  try {
    return sessionStorage.getItem(META_LEAD_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Event id for a Lead, shared by the pixel and the Conversions API (sendLead sends the same Lead
 * with hashed customer data; Meta keeps one). Only with marketing consent, or when the visitor
 * ticked the box of the form for this one message (src/components/meta-consent.tsx, `asked`),
 * once per visit and outside internal browsers; otherwise undefined and no Lead is sent.
 */
export function newMetaLeadEventId(asked = false): string | undefined {
  try {
    if (isInternalBrowser() || metaLeadSent()) return undefined;
    if (!asked && !readConsent()?.marketing) return undefined;
    return crypto.randomUUID();
  } catch {
    return undefined;
  }
}

/**
 * Meta pixel "Lead" after a questionnaire request the server accepted. The Meta campaigns of the
 * questionnaire optimise on this event (pixel LEAD). Only with marketing consent. With the
 * visitor's e-mail, phone and name as advanced matching (the pixel hashes them before sending)
 * and the hashed lead id as external_id, so Meta can match the Lead to a person.
 */
export function trackMetaLead(input: {
  form: string;
  region?: string | undefined;
  eventId?: string | undefined;
  /** Name of the extra event for a lead whose budget fits (to steer the ads on later). */
  qualified?: string | undefined;
  user?: {
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    externalId?: string | undefined;
  };
}) {
  try {
    if (isInternalBrowser()) return;
    if (!readConsent()?.marketing) return;
    const win = w();
    if (!win.fbq) return;
    const u = input.user;
    if (u) {
      const match: Record<string, string> = {};
      if (u.email) match["em"] = u.email.trim().toLowerCase();
      const phone = (u.phone ?? "").replace(/\D/g, "");
      if (phone.length >= 8) match["ph"] = phone;
      if (u.firstName) match["fn"] = u.firstName.trim().toLowerCase();
      if (u.lastName) match["ln"] = u.lastName.trim().toLowerCase();
      if (u.externalId) match["external_id"] = u.externalId;
      if (Object.keys(match).length) {
        win.fbq("init", TRACKING.metaPixel, match);
        win.fbq("init", TRACKING.metaPixelAds, match);
      }
    }
    // No event id with consent: this visitor's Lead was already counted in this visit.
    if (input.eventId)
      win.fbq(
        "track",
        "Lead",
        {
          content_name: input.form,
          content_category: "vragenlijst",
          ...(input.region ? { region: input.region } : {}),
        },
        { eventID: input.eventId },
      );
    if (input.qualified)
      win.fbq(
        "trackCustom",
        input.qualified,
        { content_name: input.form },
        ...(input.eventId ? [{ eventID: `${input.eventId}-q` }] : []),
      );
  } catch {
    // Tracking never breaks a form.
  }
}
