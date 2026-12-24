/**
 * Bot protection for the website forms (browser side). Renders Cloudflare Turnstile, which is
 * invisible for almost every visitor and only shows a small check when it is unsure. The
 * script (about 1.7 MB with its checks) loads when the form comes into view or the visitor
 * starts on it, so the token is ready when they send and pages without a form stay fast. The token and the time it
 * took to fill in the form are sent with the form and checked on the server
 * (src/lib/bot-guard.server.ts). Without VITE_TURNSTILE_SITE_KEY the widget is skipped.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n";

const SITE_KEY = (import.meta.env["VITE_TURNSTILE_SITE_KEY"] as string | undefined) ?? "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let scriptPromise: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  scriptPromise ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.defer = true;
    s.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile"));
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile script blocked"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** Turnstile language codes for the site languages. */
const LANG: Record<string, string> = {
  nl: "nl",
  "nl-be": "nl",
  "fr-be": "fr",
  en: "en",
  fr: "fr",
  es: "es",
  pl: "pl",
  de: "de",
};

/**
 * Use in a form: put `guard.widget` inside the <form>, and send `await guard.proof()` with the
 * data. Call `guard.reset()` after sending (a token works once).
 */
export function useBotGuard() {
  const { locale } = useI18n();
  // State as well as a ref: a form that opens later (last step of the questions) still gets its
  // check, because the effect below runs again once the box is on the page.
  const box = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState<HTMLDivElement | null>(null);
  const place = useCallback((el: HTMLDivElement | null) => {
    box.current = el;
    setMounted(el);
  }, []);
  const widget = useRef<string | null>(null);
  const token = useRef<string>("");
  const waiters = useRef<Array<(t: string) => void>>([]);
  const openedAt = useRef<number>(0);
  const lastError = useRef<string>("");
  // Raised after each sent form: a fresh, invisible check (a reset one is shown by Cloudflare).
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    openedAt.current = Date.now();
  }, [locale.code, generation]);

  useEffect(() => {
    const el = mounted;
    if (!SITE_KEY || !el) return;
    let cancelled = false;
    const start = () => {
      loadTurnstile()
        .then((ts) => {
          if (cancelled || widget.current || !box.current) return;
          widget.current = ts.render(box.current, {
            sitekey: SITE_KEY,
            appearance: "interaction-only",
            size: "flexible",
            language: LANG[locale.code] ?? "auto",
            // Only visible while Cloudflare really asks the visitor for a click.
            "before-interactive-callback": () => box.current?.classList.add("is-interactive"),
            "after-interactive-callback": () => box.current?.classList.remove("is-interactive"),
            callback: (t: string) => {
              token.current = t;
              waiters.current.splice(0).forEach((w) => w(t));
            },
            // Fetch a new token by itself when one expires or a check fails.
            retry: "auto",
            "retry-interval": 1500,
            "refresh-expired": "auto",
            "expired-callback": () => {
              token.current = "";
            },
            "error-callback": (code?: string) => {
              token.current = "";
              lastError.current = String(code ?? "unknown");
              console.warn("Turnstile error", lastError.current);
            },
          });
        })
        .catch(() => {
          // Script blocked (ad blocker, network): the server decides, the other layers apply.
        });
    };
    // Start as soon as the form comes into view (or the visitor clicks or types in it, if that is
    // first), so the invisible check is done and the token ready when they send. After a sent
    // form (generation > 0) the visitor is already on it: start at once.
    const form = el.closest("form") ?? el.parentElement;
    let started = false;
    let seen: IntersectionObserver | null = null;
    const begin = () => {
      if (started) return;
      started = true;
      form?.removeEventListener("focusin", begin);
      form?.removeEventListener("pointerdown", begin);
      seen?.disconnect();
      start();
    };
    if (generation > 0 || !form) begin();
    else {
      form.addEventListener("focusin", begin);
      form.addEventListener("pointerdown", begin);
      if (typeof IntersectionObserver === "function") {
        seen = new IntersectionObserver(
          (entries) => entries.some((e) => e.isIntersecting) && begin(),
          {
            rootMargin: "200px 0px",
          },
        );
        // A hidden form (e.g. after "thank you") has no box: observe its section instead.
        seen.observe(form.offsetParent ? form : (form.parentElement ?? form));
      }
    }
    return () => {
      cancelled = true;
      form?.removeEventListener("focusin", begin);
      form?.removeEventListener("pointerdown", begin);
      seen?.disconnect();
      try {
        if (widget.current) window.turnstile?.remove(widget.current);
      } catch {
        // Already gone.
      }
      widget.current = null;
      el.classList.remove("is-interactive");
    };
  }, [locale.code, generation, mounted]);

  /**
   * Token (waits at most 1.5 s for Turnstile, normally it is ready already) and the time the
   * visitor spent on the form. Without a token the request is still sent and accepted, labelled
   * "niet bevestigd" on the server.
   */
  const proof = useCallback(async () => {
    const elapsed = Date.now() - openedAt.current;
    if (!SITE_KEY || token.current) return { token: token.current || undefined, elapsed };
    const t = await new Promise<string>((resolve) => {
      waiters.current.push(resolve);
      setTimeout(() => resolve(""), 1500);
    });
    return { token: t || undefined, elapsed };
  }, []);

  /**
   * Turnstile error code (e.g. 110200 = this web address is not in the widget's hostnames),
   * shown next to the error on test addresses so a set-up problem is easy to spot.
   */
  const debugCode = useCallback(() => {
    if (!lastError.current || typeof window === "undefined") return "";
    const host = window.location.hostname;
    return /vibepreview|localhost|127\.0\.0\.1/.test(host)
      ? ` (Turnstile ${lastError.current} · ${host})`
      : "";
  }, []);

  /** After sending: a fresh check for a next form (a token works only once). */
  const reset = useCallback(() => {
    token.current = "";
    setGeneration((g) => g + 1);
  }, []);

  const widgetEl = <div ref={place} className="bot-guard" />;
  return { widget: widgetEl, proof, reset, debugCode };
}
