// XMS Messenger client — copy this file into a project's server code (e.g. src/server/xms-messenger.ts).
// SERVER-SIDE ONLY: it reads the project key from the environment. Never import it from browser code.
//
// Leads go through the POSTBUS (the hub's database) when this site was installed with an install
// code: the site's token sits in its own database table xms_settings (key 'postbus_token') and is
// read with the project's own SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. No XMS Secrets needed.
// This works on any address, also *.vibepreview.app, where the site cannot call the hub directly.
//
// Older installs use Secrets instead (still supported):
//   XMS_HUB_URL      e.g. https://xms-messenger.example.com   (no trailing slash)
//   XMS_PROJECT_KEY  the project's API key from XMS Messenger (starts with "xms_")
// Optional:
//   XMS_FORWARD_SECRET  to verify events the hub forwards to this app

// The hub's database. Both values are public by design (a publishable key only reaches the two
// postbus functions; the site token is what proves who sends).
const POSTBUS_URL = "https://onyiwudvyhzaddfowdms.supabase.co";
const POSTBUS_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ueWl3dWR2eWh6YWRkZm93ZG1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5NDE1NzAsImV4cCI6MjExMDUxNzU3MH0.1M4HKc5ymubCdU1Zm6Kyj6jFlCEWhGypZmbD-XzxtXY";
// The hub itself, for the inbox iframe (opened by the visitor's browser, never by this server).
const HUB_URL = "https://xms-messenger.vibepreview.app";

let tokenCache: { value: string | null; at: number } | null = null;

/** This site's postbus token from its own database, or null when the site uses Secrets. */
async function postbusToken(): Promise<string | null> {
  if (tokenCache && Date.now() - tokenCache.at < 5 * 60_000) return tokenCache.value;
  const url = (process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"])?.replace(
    /\/+$/,
    "",
  );
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? process.env["SUPABASE_SERVICE_KEY"];
  let value: string | null = null;
  if (url && key && !POSTBUS_URL.startsWith("__")) {
    try {
      const r = await fetch(`${url}/rest/v1/xms_settings?key=eq.postbus_token&select=value`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (r.ok) value = ((await r.json()) as Array<{ value: string }>)[0]?.value ?? null;
    } catch {
      value = null;
    }
  }
  tokenCache = { value, at: Date.now() };
  return value;
}

/** Drops an item in the hub's postbus. The hub picks it up within seconds. */
async function postbus(
  kind: "lead" | "notice" | "mail" | "mail_check" | "goat_note",
  payload: unknown,
): Promise<number> {
  const token = await postbusToken();
  if (!token)
    throw new XmsError("Deze site is nog niet gekoppeld aan XMS Messenger.", 500, "not_configured");
  const r = await fetch(`${POSTBUS_URL}/rest/v1/rpc/xms_postbus_submit`, {
    method: "POST",
    headers: { apikey: POSTBUS_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token, p_kind: kind, p_payload: payload }),
  });
  const body = (await r.json().catch(() => null)) as number | { message?: string } | null;
  if (!r.ok) {
    const message = body && typeof body === "object" ? body.message : undefined;
    throw new XmsError(
      message ?? `XMS Messenger antwoordde met ${r.status}.`,
      r.status,
      "postbus_error",
    );
  }
  return Number(body);
}

export interface PostbusResult<T> {
  status: "pending" | "processing" | "done" | "failed";
  error: string | null;
  result: T | null;
}

/** Reads back one of this site's own postbus items (status, error and the hub's answer). */
async function postbusResult<T>(id: number): Promise<PostbusResult<T> | null> {
  const token = await postbusToken();
  if (!token)
    throw new XmsError("Deze site is nog niet gekoppeld aan XMS Messenger.", 500, "not_configured");
  const r = await fetch(`${POSTBUS_URL}/rest/v1/rpc/xms_postbus_result`, {
    method: "POST",
    headers: { apikey: POSTBUS_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token, p_id: id }),
  });
  if (!r.ok)
    throw new XmsError(`XMS Messenger antwoordde met ${r.status}.`, r.status, "postbus_error");
  return (await r.json().catch(() => null)) as PostbusResult<T> | null;
}

/** Drops an item in the postbus and waits (max ~25 s) for the hub's answer. */
async function postbusAndWait<T>(
  kind: "mail" | "mail_check" | "goat_note",
  payload: unknown,
): Promise<T> {
  const id = await postbus(kind, payload);
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, i < 5 ? 600 : 1000));
    const res = await postbusResult<T>(id);
    if (res?.status === "done") return res.result as T;
    if (res?.status === "failed")
      throw new XmsError(
        res.error ?? "XMS Messenger kon dit niet uitvoeren.",
        502,
        "postbus_failed",
      );
  }
  throw new XmsError(
    "XMS Messenger antwoordde niet op tijd (het bericht staat wel in de wachtrij).",
    504,
    "postbus_timeout",
  );
}

export interface FollowupSent {
  from: string;
  messageId: string;
  threadId: string;
  sentAt: string;
}
export interface FollowupThread {
  replied: boolean;
  bounced: boolean;
  lastReplyAt: string | null;
  snippet: string | null;
}

export interface XmsContact {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  source: string | null;
  externalRef: string | null;
  lastInboundAt: string | null;
  lastMessageAt: string | null;
  /** When free-form text is allowed until; null = only templates. */
  serviceWindowEndsAt: string | null;
  createdAt: string;
}

export interface XmsMessage {
  id: string;
  contactId: string | null;
  channel: "whatsapp";
  direction: "in" | "out";
  purpose: "conversation" | "staff_notification";
  kind: string;
  externalId: string | null;
  from: string | null;
  to: string | null;
  templateName: string | null;
  body: string | null;
  status:
    "queued" | "accepted" | "sent" | "delivered" | "read" | "failed" | "received" | "simulated";
  error: string | null;
  sentBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface XmsLead {
  id: string;
  contactId: string;
  source: string | null;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface XmsTemplate {
  name: string;
  language: string;
  category: string;
  status: string;
  body: string | null;
  variables: number;
}

export class XmsError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "XmsError";
  }
}

function config() {
  const hub = process.env["XMS_HUB_URL"]?.replace(/\/+$/, "");
  const key = process.env["XMS_PROJECT_KEY"];
  if (!hub || !key)
    throw new XmsError(
      "XMS_HUB_URL en XMS_PROJECT_KEY moeten in de Secrets staan.",
      500,
      "not_configured",
    );
  return { hub, key };
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { hub, key } = config();
  const response = await fetch(`${hub}/api/v1${path}`, {
    ...init,
    headers: { "X-Project-Key": key, "Content-Type": "application/json", ...init.headers },
  });
  const json = (await response.json().catch(() => ({}))) as {
    error?: { code: string; message: string };
  } & T;
  if (!response.ok) {
    throw new XmsError(
      json.error?.message ?? response.statusText,
      response.status,
      json.error?.code ?? "http_error",
    );
  }
  return json;
}

/**
 * A link to this project's WhatsApp inbox, for an iframe on the site (postbus installs).
 * The link holds a one-time code (15 minutes); the inbox asks the XMS Messenger password itself.
 */
async function inboxLink(): Promise<string> {
  const token = await postbusToken();
  if (!token)
    throw new XmsError("Deze site is nog niet gekoppeld aan XMS Messenger.", 500, "not_configured");
  const r = await fetch(`${POSTBUS_URL}/rest/v1/rpc/xms_inbox_open`, {
    method: "POST",
    headers: { apikey: POSTBUS_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token }),
  });
  const body = (await r.json().catch(() => null)) as string | { message?: string } | null;
  if (!r.ok || typeof body !== "string") {
    const message = body && typeof body === "object" ? body.message : undefined;
    throw new XmsError(
      message ?? `XMS Messenger antwoordde met ${r.status}.`,
      r.status,
      "postbus_error",
    );
  }
  return `${HUB_URL}/embed?g=${encodeURIComponent(body)}`;
}

export const xms = {
  /** Link for the WhatsApp inbox iframe (postbus installs). */
  inboxLink,

  /**
   * A short report on WhatsApp to named staff of this project (postbus installs only): the hub
   * sends it with the template xms_melding_nl, only to active staff whose name matches.
   */
  /** Sends a follow-up mail from the seller's own Gmail (seller = GOAT's assigned user). */
  sendFollowupMail: (m: {
    seller: string;
    sellerName: string;
    to: string;
    subject: string;
    html: string;
    unsubscribeUrl?: string;
  }) => postbusAndWait<FollowupSent>("mail", m),

  /** Did the lead answer in this mail thread, or did the mail bounce? */
  checkFollowupThread: (c: { seller: string; threadId: string }) =>
    postbusAndWait<FollowupThread>("mail_check", c),

  /** A note on the GOAT contact (found by phone). */
  goatNote: (n: { phone: string; note: string }) => postbusAndWait<{ ok: boolean }>("goat_note", n),

  notice: async (n: { staff: string[]; title: string; text: string }) => {
    if (!(await postbusToken()))
      throw new XmsError(
        "Deze site is nog niet gekoppeld aan XMS Messenger.",
        500,
        "not_configured",
      );
    return { queued: true as const, postbusId: await postbus("notice", n) };
  },

  /** Connection test: which project this key belongs to. */
  project: () =>
    call<{
      project: {
        id: string;
        name: string;
        slug: string;
        whatsappNumber: string | null;
        whatsappConfigured: boolean;
      };
    }>("/project").then((r) => r.project),

  /**
   * Register a new lead. The hub stores it and notifies the project's staff on WhatsApp.
   * Set sendWelcome to also send the project's welcome template to the lead.
   */
  newLead: async (lead: {
    name?: string;
    phone: string;
    email?: string;
    source?: string;
    externalRef?: string;
    data?: Record<string, unknown>;
    notifyStaff?: boolean;
    sendWelcome?: boolean;
  }): Promise<
    | { queued: true; postbusId: number }
    | {
        queued?: false;
        lead: XmsLead;
        contact: XmsContact;
        notifications: Array<{ staffId: string; name: string; status: string; error?: string }>;
        welcome: XmsMessage | null;
      }
  > => {
    // Installed with an install code: hand the lead to the postbus (works on every address).
    if (await postbusToken()) return { queued: true, postbusId: await postbus("lead", lead) };
    return call("/leads", { method: "POST", body: JSON.stringify(lead) });
  },

  /** Free-form text. Only allowed within 24h after the contact's last message (409 window_closed otherwise). */
  sendText: (to: string, text: string, opts: { name?: string; sentBy?: string } = {}) =>
    call<{ message: XmsMessage; contact: XmsContact }>("/messages", {
      method: "POST",
      body: JSON.stringify({ to, text, ...opts }),
    }),

  /** Approved template. Works any time. params fill {{1}}, {{2}}, … in order. */
  sendTemplate: (
    to: string,
    /** headerImage: public https photo for a template with an IMAGE header. */
    template: { name: string; language?: string; params?: string[]; headerImage?: string },
    opts: { name?: string; sentBy?: string } = {},
  ) =>
    call<{ message: XmsMessage; contact: XmsContact }>("/messages", {
      method: "POST",
      body: JSON.stringify({ to, template: { language: "nl", ...template }, ...opts }),
    }),

  /** Full conversation with one contact (both directions), plus their leads. */
  conversation: (phone: string) =>
    call<{ contact: XmsContact | null; messages: XmsMessage[]; leads: XmsLead[] }>(
      `/conversations/${encodeURIComponent(phone)}`,
    ),

  /** Recent messages of this project, oldest first. Use `since` (ISO) for polling. */
  messages: (opts: { since?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.since) qs.set("since", opts.since);
    if (opts.limit) qs.set("limit", String(opts.limit));
    return call<{ messages: XmsMessage[] }>(`/messages${qs.size ? `?${qs}` : ""}`).then(
      (r) => r.messages,
    );
  },

  /** Approved and pending WhatsApp templates of this project's account. */
  templates: () => call<{ templates: XmsTemplate[] }>("/templates").then((r) => r.templates),
};

// ---------------------------------------------------------------------------
// Events the hub forwards to this app (configure the URL in XMS Messenger → Projecten → Doorsturen).

export type XmsEvent =
  | {
      event: "message.received";
      project: { id: string; slug: string };
      data: { contact: XmsContact; message: XmsMessage };
      sentAt: string;
    }
  | {
      event: "message.status";
      project: { id: string; slug: string };
      data: { message: XmsMessage };
      sentAt: string;
    };

/**
 * Verifies and parses a forwarded event. Use in a server route:
 *   const event = await readXmsEvent(request); if (!event) return new Response("Invalid", { status: 401 });
 */
export async function readXmsEvent(request: Request): Promise<XmsEvent | null> {
  const secret = process.env["XMS_FORWARD_SECRET"];
  const raw = await request.text();
  if (secret) {
    const header = request.headers.get("x-xms-signature") ?? "";
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
    const expected = `sha256=${[...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    if (header.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < header.length; i++) diff |= header.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) return null;
  }
  try {
    return JSON.parse(raw) as XmsEvent;
  } catch {
    return null;
  }
}

/**
 * Where the visitor of this request is right now, e.g. "Utrecht, Nederland" or "Spanje".
 * Uses what Cloudflare already attaches to every request (request.cf / cf-ipcountry):
 * no external service, no IP address stored. Returns undefined outside Cloudflare.
 */
export function visitorLocation(request: Request | undefined): string | undefined {
  if (!request) return undefined;
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
  const code =
    (typeof cf["country"] === "string" ? cf["country"] : null) ??
    request.headers.get("cf-ipcountry");
  if (!code || code === "XX" || code === "T1") return undefined;
  let country = code;
  try {
    country = new Intl.DisplayNames(["nl"], { type: "region" }).of(code) ?? code;
  } catch {
    // Keep the ISO code.
  }
  const city = typeof cf["city"] === "string" && cf["city"] ? cf["city"] : null;
  return city ? `${city}, ${country}` : country;
}

/** Regions a browser time zone pins down better than an IP address does. */
const TIMEZONE_REGIONS: Record<string, string> = {
  "Atlantic/Canary": "Canarische Eilanden",
  "Atlantic/Madeira": "Madeira",
  "Atlantic/Azores": "Azoren",
  "Africa/Ceuta": "Ceuta",
};

export interface VisitorOptions {
  /** The visitor's browser time zone, e.g. Intl.DateTimeFormat().resolvedOptions().timeZone. */
  timezone?: string | undefined;
  /** "On site" (hot lead) when the time zone is one of these, e.g. ["Atlantic/Canary"]. */
  onSiteTimezones?: string[];
  /** …or when the country (ISO code) is one of these, e.g. ["ES"]. */
  onSiteCountries?: string[];
  /** Look up the city from the visitor's IP when Cloudflare does not give it. Default true. */
  lookupCity?: boolean;
}

export interface VisitorInfo {
  /** e.g. "Canarische Eilanden — TER PLAATSE! 🔥 · via gsm" or "Gent, België · via computer" */
  label: string;
  place: string | undefined;
  /** The city alone, when known. */
  city: string | undefined;
  device: "gsm" | "tablet" | "computer";
  onSite: boolean;
}

/** The visitor's public IP address, from the headers Cloudflare and proxies set. */
function visitorIp(headers: Headers | undefined): string | undefined {
  const raw =
    headers?.get("cf-connecting-ip") ||
    headers?.get("x-real-ip") ||
    headers?.get("x-forwarded-for")?.split(",")[0];
  const ip = raw?.trim();
  if (!ip || ip.length > 45) return undefined;
  // Private and local addresses have no location.
  if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80)/i.test(ip))
    return undefined;
  return ip;
}

/**
 * City of an IP address via GeoJS (free, no key). Server side only, so the visitor notices
 * nothing; gives up after 1.5 s so the form never waits. Undefined when unknown.
 */
async function lookupCity(
  ip: string,
): Promise<{ city: string | undefined; timezone: string | undefined } | undefined> {
  try {
    const response = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return undefined;
    const geo = (await response.json()) as { city?: unknown; timezone?: unknown };
    return {
      city: typeof geo.city === "string" && geo.city.trim() ? geo.city.trim() : undefined,
      timezone: typeof geo.timezone === "string" ? geo.timezone : undefined,
    };
  } catch {
    return undefined;
  }
}

/**
 * Where the visitor is right now and on what device, for the lead notification. Uses the
 * country Cloudflare attaches to the request, the city (from Cloudflare when available, else
 * looked up from the visitor's IP on the server), the browser time zone (which knows "Canary
 * Islands" even on a foreign SIM or VPN) and the User-Agent. The visitor sees nothing of this.
 * Send `label` as data.current_location, plus `device` and `onSite` if useful.
 */
export async function describeVisitor(
  request: Request | undefined,
  options: VisitorOptions = {},
): Promise<VisitorInfo> {
  const req = request as
    | (Request & {
        cf?: Record<string, unknown>;
        runtime?: { cloudflare?: { request?: { cf?: Record<string, unknown> } } };
      })
    | undefined;
  const cf = req?.cf ?? req?.runtime?.cloudflare?.request?.cf ?? {};
  const headers = request?.headers;
  const code =
    (typeof cf["country"] === "string" ? cf["country"] : null) ??
    headers?.get("cf-ipcountry") ??
    null;
  let country: string | undefined;
  if (code && code !== "XX" && code !== "T1") {
    try {
      country = new Intl.DisplayNames(["nl"], { type: "region" }).of(code) ?? code;
    } catch {
      country = code;
    }
  }
  let city: string | undefined =
    (typeof cf["city"] === "string" && cf["city"]) || headers?.get("cf-ipcity") || undefined;
  let tz = options.timezone?.trim() || undefined;
  if (!city && options.lookupCity !== false) {
    const ip = visitorIp(headers);
    const geo = ip ? await lookupCity(ip) : undefined;
    // An IP in another time zone than the browser (mobile networks route via the mainland,
    // VPNs) names the wrong city: then show none rather than a wrong one.
    const sameZone = !tz || !geo?.timezone || geo.timezone === tz;
    city = sameZone ? geo?.city : undefined;
    tz ??= geo?.timezone;
  }
  const region = tz ? TIMEZONE_REGIONS[tz] : undefined;
  const area = region ?? country;
  const place = city && area ? `${city}, ${area}` : (area ?? city ?? undefined);

  const ua = headers?.get("user-agent") ?? "";
  const device: VisitorInfo["device"] = /iPad|Tablet|Tab(?!le)|Kindle|Silk/i.test(ua)
    ? "tablet"
    : /Mobi|Android|iPhone|iPod/i.test(ua)
      ? "gsm"
      : "computer";

  const onSite =
    Boolean(tz && options.onSiteTimezones?.includes(tz)) ||
    Boolean(code && options.onSiteCountries?.includes(code));

  const label = `${place ?? "Onbekend"}${onSite ? " — TER PLAATSE! 🔥" : ""} · via ${device}`;
  return { label, place, city, device, onSite };
}
