import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { localeHome, type Locale } from "@/i18n/locales";
import { chooseLocale, rememberLanguage } from "@/lib/language-choice";

/**
 * Visitors in Belgium on the Dutch (/nl) or French (/fr) version get a small suggestion to
 * switch to the Belgian version, instead of an automatic redirect. Dismissed = not shown again.
 * On the English home page "/" (x-default, never redirected: src/server.ts) visitors whose
 * device or country points to another language get the same kind of suggestion.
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

/** The suggestion on "/", in the language it suggests. */
const HOME_TEXT: Partial<Record<Locale, { msg: string; go: string; close: string }>> = {
  nl: {
    msg: "Deze website is er ook in het Nederlands.",
    go: "Naar de Nederlandse versie",
    close: "Sluiten",
  },
  "nl-be": {
    msg: "Deze website is er ook in het Nederlands.",
    go: "Naar de Belgische versie",
    close: "Sluiten",
  },
  fr: { msg: "Ce site existe aussi en français.", go: "Voir en français", close: "Fermer" },
  "fr-be": {
    msg: "Ce site existe aussi en français.",
    go: "Passer à la version belge",
    close: "Fermer",
  },
  es: { msg: "Esta web también está en español.", go: "Ver en español", close: "Cerrar" },
  pl: { msg: "Ta strona jest też dostępna po polsku.", go: "Zobacz po polsku", close: "Zamknij" },
  de: {
    msg: "Diese Website gibt es auch auf Deutsch.",
    go: "Auf Deutsch ansehen",
    close: "Schließen",
  },
};

function HomeHint() {
  const [code, setCode] = useState<Locale | null>(null);
  useEffect(() => {
    // A language picked in the menu before: the server sends "/" there, but a copy of "/"
    // from the edge cache does not, so do it here as well.
    const saved = document.cookie.match(/(?:^|;\s*)ge_lang=([a-z-]+)/)?.[1] as Locale | undefined;
    if (
      saved &&
      saved !== "en" &&
      HOME_TEXT[saved] &&
      !/(?:^|;\s*)ge_keep=1/.test(document.cookie)
    ) {
      location.replace(localeHome(saved) + location.search + location.hash);
      return;
    }
    try {
      if (localStorage.getItem(DISMISSED)) return;
    } catch {
      // Storage blocked: ask anyway.
    }
    let cancelled = false;
    fetch("/api/country")
      .then((r) => r.json() as Promise<{ country: string | null }>)
      .catch(() => ({ country: null }))
      .then((d) => {
        if (cancelled) return;
        const c = chooseLocale({
          acceptLanguage: (navigator.languages ?? [navigator.language]).join(","),
          country: d.country,
        });
        if (c !== "en" && HOME_TEXT[c]) setCode(c);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const t = code ? HOME_TEXT[code] : undefined;
  if (!code || !t) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // Storage blocked.
    }
    setCode(null);
  };
  return (
    <div className="locale-hint" role="note" lang={code.slice(0, 2)}>
      <span>{t.msg}</span>
      <a href={localeHome(code)} onClick={() => rememberLanguage(code)}>
        {t.go} →
      </a>
      <button type="button" aria-label={t.close} onClick={dismiss}>
        ×
      </button>
    </div>
  );
}

export function LocaleHint() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return path === "/" ? <HomeHint /> : <RegionalHint path={path} />;
}

function RegionalHint({ path }: { path: string }) {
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
