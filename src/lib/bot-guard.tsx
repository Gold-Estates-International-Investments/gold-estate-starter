/**
 * Bot protection for the website forms (browser side). Renders Cloudflare Turnstile, which is
 * invisible for almost every visitor and only shows a small check when it is unsure. The
 * script loads when the form comes into view, so pages stay fast. The token and the time it
 * took to fill in the form are sent with the form and checked on the server
 * (src/lib/bot-guard.server.ts). Without VITE_TURNSTILE_SITE_KEY the widget is skipped.
 */
import { useCallback, useEffect, useRef } from "react";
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
  const box = useRef<HTMLDivElement | null>(null);
  const widget = useRef<string | null>(null);
  const token = useRef<string>("");
  const waiters = useRef<Array<(t: string) => void>>([]);
  const openedAt = useRef<number>(0);

  useEffect(() => {
    openedAt.current = Date.now();
    const el = box.current;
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
            callback: (t: string) => {
              token.current = t;
              waiters.current.splice(0).forEach((w) => w(t));
            },
            "expired-callback": () => {
              token.current = "";
            },
            "error-callback": () => {
              token.current = "";
            },
          });
        })
        .catch(() => {
          // Script blocked (ad blocker, network): the server decides, the other layers apply.
        });
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [locale.code]);

  /** Token (waits up to 8 s for Turnstile) and the time the visitor spent on the form. */
  const proof = useCallback(async () => {
    const elapsed = Date.now() - openedAt.current;
    if (!SITE_KEY || token.current) return { token: token.current || undefined, elapsed };
    const t = await new Promise<string>((resolve) => {
      waiters.current.push(resolve);
      setTimeout(() => resolve(""), 8000);
    });
    return { token: t || undefined, elapsed };
  }, []);

  const reset = useCallback(() => {
    token.current = "";
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  const widgetEl = <div ref={box} className="bot-guard" />;
  return { widget: widgetEl, proof, reset };
}
