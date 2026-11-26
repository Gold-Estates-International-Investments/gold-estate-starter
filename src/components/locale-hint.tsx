import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { rememberLanguage } from "@/lib/language-choice";

/**
 * Visitors in Belgium on the Dutch (/nl) or French (/fr) version get a small suggestion to
 * switch to the Belgian version, instead of an automatic redirect. Dismissed = not shown again.
 */
const TEXT = {
  nl: {
    msg: "Je bekijkt de Nederlandse versie.",
    go: "Naar de Belgische versie",
    close: "Sluiten",
  },
  fr: {
    msg: "Vous consultez la version française.",
    go: "Passer à la version belge",
    close: "Fermer",
  },
} as const;
const DISMISSED = "ge.localehint.dismissed";

export function LocaleHint() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const lang =
    path === "/nl" || path.startsWith("/nl/")
      ? "nl"
      : path === "/fr" || path.startsWith("/fr/")
        ? "fr"
        : null;
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!lang) return setShow(false);
    try {
      if (localStorage.getItem(DISMISSED)) return;
    } catch {
      // Storage blocked: ask anyway.
    }
    let cancelled = false;
    fetch("/api/country")
      .then((r) => r.json() as Promise<{ country: string | null }>)
      .then((d) => !cancelled && d.country === "BE" && setShow(true))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang]);

  if (!lang || !show) return null;
  const t = TEXT[lang];
  const target = `/${lang}-be${path.slice(lang.length + 1)}${typeof location !== "undefined" ? location.search : ""}`;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // Storage blocked.
    }
    setShow(false);
  };
  return (
    <div className="locale-hint" role="note">
      <span className="locale-hint-flag" aria-hidden="true" />
      <span>{t.msg}</span>
      <a
        href={target}
        onClick={() => {
          rememberLanguage(lang === "nl" ? "nl-be" : "fr-be");
          dismiss();
        }}
      >
        {t.go} →
      </a>
      <button type="button" aria-label={t.close} onClick={dismiss}>
        ×
      </button>
    </div>
  );
}
