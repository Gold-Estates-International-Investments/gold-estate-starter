import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { contact } from "@/data/gold-estates";
import { searchActions } from "@/lib/search-store";

/**
 * Languages offered in the switcher. Only English has content so far; set `ready: true`
 * (and add the translated routes, e.g. /nl and /fr) once a translation is available.
 */
const languages = [
  { code: "en", short: "EN", label: "English", ready: true },
  { code: "nl", short: "NL", label: "Nederlands", ready: false },
  { code: "fr", short: "FR", label: "Français", ready: false },
] as const;

type LangCode = (typeof languages)[number]["code"];

const navItems = [
  { label: "Spain", href: "/#board", onClick: () => searchActions.browse("es") },
  { label: "Dubai", href: "/#board", onClick: () => searchActions.browse("ae") },
  { label: "Properties", href: "/#results" },
  { label: "About", href: "/#builder" },
  { label: "Clients", href: "/#voices" },
];

function LanguageSwitcher({
  lang,
  onChange,
}: {
  lang: LangCode;
  onChange: (code: LangCode) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const current = languages.find((l) => l.code === lang) ?? languages[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="lang-wrap" ref={wrap}>
      <button
        className="tool lang"
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Language: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
      >
        {current.short}
      </button>
      {open && (
        <ul className="lang-menu" aria-label="Choose language">
          {languages.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                lang={l.code}
                aria-current={l.code === lang ? "true" : undefined}
                disabled={!l.ready}
                onClick={() => {
                  onChange(l.code);
                  setOpen(false);
                }}
              >
                <span className="lang-code">{l.short}</span>
                <span>{l.label}</span>
                {!l.ready && <span className="lang-soon">Soon</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MobileMenu({
  open,
  onClose,
  lang,
  onLang,
}: {
  open: boolean;
  onClose: () => void;
  lang: LangCode;
  onLang: (code: LangCode) => void;
}) {
  return (
    <div
      id="mobile-menu"
      className={`mobile-menu${open ? " open" : ""}`}
      aria-hidden={!open}
      inert={!open}
    >
      <nav className="mobile-menu-nav" aria-label="Mobile">
        {navItems.map((item, i) => (
          <a
            key={item.label}
            href={item.href}
            style={{ transitionDelay: open ? `${80 + i * 40}ms` : "0ms" }}
            onClick={() => {
              item.onClick?.();
              onClose();
            }}
          >
            <span>{item.label}</span>
            <Icon name="arrow" />
          </a>
        ))}
      </nav>
      <div className="mobile-menu-foot">
        <a className="btn btn-gold" href="/#talk" onClick={onClose}>
          Let’s talk <Icon name="arrow" />
        </a>
        <div className="mobile-menu-vip">
          <span className="label">VIP service, 24/7</span>
          <a className="num" href={contact.vipPhoneHref}>
            {contact.vipPhone}
          </a>
        </div>
        <div className="mobile-menu-lang" role="group" aria-label="Language">
          {languages.map((l) => (
            <button
              key={l.code}
              type="button"
              lang={l.code}
              aria-pressed={l.code === lang}
              disabled={!l.ready}
              title={l.ready ? l.label : `${l.label} — coming soon`}
              onClick={() => onLang(l.code)}
            >
              {l.short}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [lang, setLang] = useState<LangCode>("en");

  // Lock page scroll while the menu is open; close with Escape or when the screen gets wide.
  useEffect(() => {
    if (!menuOpen) return;
    document.documentElement.classList.add("menu-open");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    const mq = window.matchMedia("(min-width: 1081px)");
    const onWide = () => mq.matches && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onWide);
    return () => {
      document.documentElement.classList.remove("menu-open");
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onWide);
    };
  }, [menuOpen]);

  return (
    <header className={`site-header${menuOpen ? " is-menu-open" : ""}`}>
      <div className="wrap header-row">
        <a
          className="logo"
          href="/#top"
          aria-label="Gold Estates — home"
          onClick={() => setMenuOpen(false)}
        >
          <img
            src="/assets/logo-positive.svg"
            alt="Gold Estates International Investments"
            width={482}
            height={89}
          />
        </a>
        <nav className="main-nav" aria-label="Main">
          {navItems.map((item) => (
            <a key={item.label} href={item.href} onClick={item.onClick}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="header-tools">
          <LanguageSwitcher lang={lang} onChange={setLang} />
          <a className="tool" href="/#results" aria-label="Favourites">
            <Icon name="heart" />
          </a>
          <a className="btn btn-gold" href="/#talk">
            Let’s talk <Icon name="arrow" />
          </a>
          <button
            className="tool menu-btn"
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Icon name={menuOpen ? "x" : "menu"} />
          </button>
        </div>
      </div>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} lang={lang} onLang={setLang} />
    </header>
  );
}
