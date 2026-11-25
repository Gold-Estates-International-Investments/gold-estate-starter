import { useEffect, useId, useRef, useState } from "react";
import {
  airportByCode,
  airportName,
  airportNameFrom,
  airportsOf,
  COUNTRY_ORDER,
  countryForLocale,
  type AirportCountry,
} from "@/data/airports";
import { useI18n } from "@/i18n";
import { chooseAirport } from "@/lib/airport";

/** French elision: "Départs d'Amsterdam", "Départs de Bruxelles". */
function titleFor(fromWord: string, name: string) {
  if (fromWord === "Départs de" && /^[aeiouyhâéèêîôûAEIOUYHÂÉÈÊÎÔÛ]/.test(name))
    return { lead: "Départs d’", name, glue: "" };
  return { lead: fromWord, name, glue: " " };
}

/**
 * Board title "Vertrek vanuit Eindhoven ▾": the place name opens a small menu with the
 * airports of the country (largest first) and "Another country…". Keyboard: Enter/Space opens,
 * arrows move, Escape closes and returns to the button.
 */
export function AirportPicker({ code }: { code: string }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const own = countryForLocale(locale.code);
  const current = airportByCode(code);
  const [country, setCountry] = useState<AirportCountry | "pick">(current?.country ?? own);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[role=menuitemradio],[role=menuitem]")?.focus();
    const away = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open, country]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const items = [
      ...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio],[role=menuitem]") ??
        []),
    ];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    }
  };

  const name = current ? airportNameFrom(current, locale.code) : "";
  const title = titleFor(t.board.fromWord, name);
  const list = country === "pick" ? [] : airportsOf(country);

  return (
    <span className="airport-pick">
      {title.lead}
      {title.glue}
      <button
        ref={button}
        type="button"
        className="airport-pick-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${t.board.chooseAirport}: ${name}`}
        onClick={() => {
          setCountry(current?.country ?? own);
          setOpen((o) => !o);
        }}
      >
        {name}
        <span className="airport-pick-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="airport-menu" id={id} role="menu" ref={menu} onKeyDown={onKey}>
          <div className="airport-menu-head">
            {country === "pick" ? t.board.otherCountry : t.board.airportCountries[country]}
          </div>
          {country === "pick"
            ? COUNTRY_ORDER.map((c) => (
                <button key={c} type="button" role="menuitem" onClick={() => setCountry(c)}>
                  {t.board.airportCountries[c]}
                </button>
              ))
            : list.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={a.code === code}
                  onClick={() => {
                    chooseAirport(a.code);
                    close();
                  }}
                >
                  <span>{airportName(a, locale.code)}</span>
                  <span className="airport-code">{a.code}</span>
                </button>
              ))}
          <button
            type="button"
            role="menuitem"
            className="airport-menu-other"
            onClick={() => setCountry(country === "pick" ? (current?.country ?? own) : "pick")}
          >
            {country === "pick" ? t.board.backToAirports : t.board.otherCountry}
          </button>
        </div>
      )}
    </span>
  );
}
