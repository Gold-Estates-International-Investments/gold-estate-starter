import { useEffect, useRef, useState } from "react";
import { Flag } from "@/components/flags";
import { Icon } from "@/components/icons";
import { contact } from "@/data/gold-estates";
import { locales, localeHome, useI18n, type LocaleInfo } from "@/i18n";
import { searchActions } from "@/lib/search-store";

function useNavItems() {
  const { t, prefix } = useI18n();
  const home = `${prefix}/`;
  return [
    { label: t.countries.es, href: `${home}#board`, onClick: () => searchActions.browse("es") },
    { label: t.countries.ae, href: `${home}#board`, onClick: () => searchActions.browse("ae") },
    { label: t.nav.properties, href: `${home}#results` },
    { label: t.nav.about, href: `${home}#builder` },
    { label: t.nav.clients, href: `${home}#voices` },
  ];
}

/** Language links point to the home page of each language (/, /nl, /nl-be, …). */
function LanguageSwitcher({ current }: { current: LocaleInfo }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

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
        aria-label={`${t.nav.language}: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Flag code={current.flag} />
        <span>{current.short}</span>
      </button>
      {open && (
        <ul className="lang-menu" aria-label={t.nav.chooseLanguage}>
          {locales.map((l) => (
            <li key={l.code}>
              <a
                href={localeHome(l.code)}
                hrefLang={l.htmlLang}
                lang={l.htmlLang}
                title={l.label}
                aria-current={l.code === current.code ? "true" : undefined}
                onClick={() => setOpen(false)}
              >
                <Flag code={l.flag} />
                <span className="lang-code">{l.short}</span>
                <span className="visually-hidden">{l.label}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale, prefix } = useI18n();
  const navItems = useNavItems();
  return (
    <div
      id="mobile-menu"
      className={`mobile-menu${open ? " open" : ""}`}
      aria-hidden={!open}
      inert={!open}
    >
      <nav className="mobile-menu-nav" aria-label={t.nav.mobile}>
        {navItems.map((item, i) => (
          <a
            key={item.href + item.label}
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
        <a className="btn btn-gold" href={`${prefix}/#talk`} onClick={onClose}>
          {t.nav.letsTalk} <Icon name="arrow" />
        </a>
        <div className="mobile-menu-vip">
          <span className="label">{t.contact.vipLabel}</span>
          <a className="num" href={contact.vipPhoneHref}>
            {contact.vipPhone}
          </a>
        </div>
        <div className="mobile-menu-lang" role="group" aria-label={t.nav.language}>
          {locales.map((l) => (
            <a
              key={l.code}
              href={localeHome(l.code)}
              hrefLang={l.htmlLang}
              lang={l.htmlLang}
              aria-current={l.code === locale.code ? "true" : undefined}
              aria-label={l.label}
              title={l.label}
            >
              <Flag code={l.flag} />
              <span>{l.short}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const { t, locale, prefix } = useI18n();
  const navItems = useNavItems();
  const [menuOpen, setMenuOpen] = useState(false);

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
          href={`${prefix}/#top`}
          aria-label={t.nav.home}
          onClick={() => setMenuOpen(false)}
        >
          <img
            src="/assets/logo-positive.svg"
            alt="Gold Estates International Investments"
            width={482}
            height={89}
          />
        </a>
        <nav className="main-nav" aria-label={t.nav.main}>
          {navItems.map((item) => (
            <a key={item.href + item.label} href={item.href} onClick={item.onClick}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="header-tools">
          <LanguageSwitcher current={locale} />
          <a className="tool" href={`${prefix}/#results`} aria-label={t.nav.favourites}>
            <Icon name="heart" />
          </a>
          <a className="btn btn-gold" href={`${prefix}/#talk`}>
            {t.nav.letsTalk} <Icon name="arrow" />
          </a>
          <button
            className="tool menu-btn"
            type="button"
            aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Icon name={menuOpen ? "x" : "menu"} />
          </button>
        </div>
      </div>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}
