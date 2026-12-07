import { areasPath, REGIONS, regionByDb, regionPath, townPath } from "@/lib/areas";
import { useEffect, useRef, useState } from "react";
import { rememberLanguage } from "@/lib/language-choice";
import { restoreLanguageHandoff, saveLanguageHandoff } from "@/lib/language-handoff";
import { FavoritesPanel } from "@/components/favorites-panel";
import { favoritesPanel, useFavorites } from "@/lib/favorites";
import { Flag } from "@/components/flags";
import { Icon } from "@/components/icons";
import { board, contact, type Country } from "@/data/gold-estates";
import { usePhone } from "@/lib/phone";
import { GuideLinks } from "@/components/guides/guides-page";
import {
  blogPath,
  guidesPath,
  getLocale,
  listingsPath,
  locales,
  projectsPath,
  localeHome,
  teamPath,
  useI18n,
  type Locale,
  type LocaleInfo,
} from "@/i18n";
import { searchActions } from "@/lib/search-store";

/**
 * Header with a hamburger menu on every screen size (client request): the top bar stays
 * calm and keeps a free slot in the middle for temporary actions (see `announcement` in
 * src/i18n). The "Menu" label next to the three lines tells visitors where the menu is.
 */

function useMenuLinks() {
  const { t, locale } = useI18n();
  const home = localeHome(locale.code);
  return [
    { label: t.countries.es, href: `${home}#board`, onClick: () => searchActions.browse("es") },
    { label: t.countries.ae, href: `${home}#board`, onClick: () => searchActions.browse("ae") },
    { label: t.nav.properties, href: listingsPath(locale.code) },
    { label: t.areas.nav, href: areasPath(locale.code) },
    { label: t.nav.projects, href: projectsPath(locale.code) },
    { label: t.nav.about, href: `${home}#builder` },
    { label: t.team.nav, href: teamPath(locale.code) },
    { label: t.nav.clients, href: `${home}#voices` },
    { label: t.nav.guides, href: guidesPath(locale.code) },
    { label: t.nav.blog, href: blogPath(locale.code) },
    { label: t.nav.contact, href: `${home}#talk` },
  ];
}

/**
 * The languages in the menu, with one Belgian flag ("BE"): Belgian Dutch or Belgian French,
 * whichever fits the visitor (the current page, else the device language).
 */
function useMenuLocales(_current: LocaleInfo): readonly LocaleInfo[] {
  const [french, setFrench] = useState(false);
  useEffect(() => {
    try {
      const prefs = (navigator.languages ?? [navigator.language]).map((l) => l.toLowerCase());
      const fr = prefs.findIndex((l) => l.startsWith("fr"));
      const nl = prefs.findIndex((l) => l.startsWith("nl"));
      setFrench(fr >= 0 && (nl < 0 || fr < nl));
    } catch {
      // No language info: Belgian Dutch.
    }
  }, []);
  // The Belgian flag follows the language of the visitor's device (French → Belgian French,
  // otherwise Flemish), whatever page they come from: the French flag is plain French.
  const belgian: LocaleInfo["code"] = french ? "fr-be" : "nl-be";
  // Gold Estates is a Belgian company: the Belgian flag always comes first, whichever
  // language (Flemish or Belgian French) is behind it; then the others in their fixed order.
  return [getLocale(belgian), ...locales.filter((l) => l.code !== "nl-be" && l.code !== "fr-be")];
}

/**
 * Where each language link goes: the same page in that language when the page lists one
 * (its hreflang links in <head>, e.g. a project or property with its own slug per language),
 * otherwise the home page of that language. Read again each time a menu opens, so it always
 * matches the page the visitor is on.
 */
function useLanguageHrefs(open: boolean): (l: LocaleInfo) => string {
  const [byLang, setByLang] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    const found: Record<string, string> = {};
    document.head
      .querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')
      .forEach((link) => {
        try {
          const url = new URL(link.href);
          found[link.hreflang.toLowerCase()] = url.pathname + url.search;
        } catch {
          // Not a usable address: that language falls back to its home page.
        }
      });
    setByLang(found);
  }, [open]);
  return (l) => byLang[l.htmlLang.toLowerCase()] ?? localeHome(l.code);
}

/** Language links: the current page in the other language, else that language's home page. */
function LanguageSwitcher({ current }: { current: LocaleInfo }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const menuLocales = useMenuLocales(current);
  const hrefFor = useLanguageHrefs(open);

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
          {menuLocales.map((l) => (
            <li key={l.code}>
              <a
                href={hrefFor(l)}
                hrefLang={l.htmlLang}
                lang={l.htmlLang}
                title={l.label}
                aria-current={l.code === current.code ? "true" : undefined}
                onClick={(e) => {
                  rememberLanguage(l.code);
                  saveLanguageHandoff(e.currentTarget.href);
                  setOpen(false);
                }}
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

/** Middle of the header: a temporary action when set, otherwise the VIP line. */
function HeaderNote() {
  const phone = usePhone();
  const { t } = useI18n();
  const a = t.announcement;
  return (
    <div className="header-note">
      {a ? (
        <>
          <span className="label">{a.label}</span>
          <a href={a.href}>
            {a.text} <Icon name="arrow" />
          </a>
        </>
      ) : (
        <>
          <span className="label">{t.contact.vipLabel}</span>
          <a className="num" href={phone.href}>
            {phone.display}
          </a>
        </>
      )}
    </div>
  );
}

/**
 * A region in the menu links to its own page (indexable), not to a search: a Spanish coast to
 * its region page, a Dubai community to its page under Dubai. Coasts without a page keep the search.
 */
function regionHref(code: Locale, region: string, country: Country): string {
  if (country === "ae") {
    const dubai = REGIONS.find((x) => x.country === "ae");
    if (dubai) return townPath(code, dubai, region);
  }
  const r = regionByDb(region);
  return r ? regionPath(code, r) : `${listingsPath(code)}?q=${encodeURIComponent(region)}`;
}

function RegionList({ country, onPick }: { country: Country; onPick: () => void }) {
  const { t, locale } = useI18n();
  return (
    <div className="site-menu-col">
      <p className="label">{t.countries[country]}</p>
      <ul>
        {board
          .filter((r) => r.c === country)
          .map((r) => (
            <li key={r.region}>
              <a href={regionHref(locale.code, r.region, r.c)} onClick={onPick}>
                {regionByDb(r.region)?.name[locale.code] ?? r.region}
              </a>
            </li>
          ))}
      </ul>
    </div>
  );
}

function SiteMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const phone = usePhone();
  const { t, locale } = useI18n();
  const menuLocales = useMenuLocales(locale);
  const hrefFor = useLanguageHrefs(open);
  const home = localeHome(locale.code);
  const links = useMenuLinks();
  return (
    <div
      id="site-menu"
      className={`site-menu${open ? " open" : ""}`}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="site-menu-body">
        <nav className="site-menu-nav" aria-label={t.nav.main}>
          {links.map((item, i) => (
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
        <RegionList country="es" onPick={onClose} />
        <RegionList country="ae" onPick={onClose} />
        <div className="site-menu-col">
          <p className="label">{t.footer.guides}</p>
          <GuideLinks onPick={onClose} />
        </div>
      </div>
      <div className="site-menu-foot">
        <div className="site-menu-foot-inner">
          <a className="btn btn-gold" href={`${home}#talk`} onClick={onClose}>
            {t.nav.letsTalk} <Icon name="arrow" />
          </a>
          <div className="site-menu-vip">
            <span className="label">{t.contact.vipLabel}</span>
            <a className="num" href={phone.href}>
              {phone.display}
            </a>
          </div>
          <div className="site-menu-lang" role="group" aria-label={t.nav.language}>
            {menuLocales.map((l) => (
              <a
                key={l.code}
                href={hrefFor(l)}
                hrefLang={l.htmlLang}
                lang={l.htmlLang}
                aria-current={l.code === locale.code ? "true" : undefined}
                aria-label={l.label}
                title={l.label}
                onClick={(e) => {
                  rememberLanguage(l.code);
                  saveLanguageHandoff(e.currentTarget.href);
                }}
              >
                <Flag code={l.flag} />
                <span>{l.short}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Heart in the header: number of saved homes; opens "My favourites". */
function FavoritesButton() {
  const { t } = useI18n();
  const count = useFavorites().length;
  return (
    <button
      type="button"
      className="tool fav-tool"
      aria-label={count ? `${t.nav.favourites}: ${t.favorites.count(count)}` : t.nav.favourites}
      onClick={() => favoritesPanel.open()}
    >
      <Icon name="heart" />
      {count > 0 && <span className="fav-badge num">{count}</span>}
    </button>
  );
}

export function SiteHeader() {
  const { t, locale } = useI18n();
  const home = localeHome(locale.code);
  const [menuOpen, setMenuOpen] = useState(false);
  const [nudge, setNudge] = useState(false);

  // Coming from the language switch: back to the same place on the page.
  useEffect(restoreLanguageHandoff, []);

  // Lock page scroll while the menu is open; close with Escape.
  useEffect(() => {
    if (!menuOpen) return;
    document.documentElement.classList.add("menu-open");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.classList.remove("menu-open");
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Subtle hint: once per visit, the menu lines move briefly so visitors notice the menu.
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("ge-menu-hint") === "1";
    } catch {
      // Storage unavailable: just show the hint.
    }
    if (seen) return;
    const id = setTimeout(() => {
      setNudge(true);
      try {
        sessionStorage.setItem("ge-menu-hint", "1");
      } catch {
        // Ignore: the hint may show again next time.
      }
    }, 1800);
    return () => clearTimeout(id);
  }, []);

  return (
    <header className={`site-header${menuOpen ? " is-menu-open" : ""}`}>
      <div className="wrap header-row">
        <a
          className="logo"
          href={`${home}#top`}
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
        <HeaderNote />
        <div className="header-tools">
          <LanguageSwitcher current={locale} />
          <FavoritesButton />
          <a className="btn btn-gold" href={`${home}#talk`}>
            {t.nav.letsTalk} <Icon name="arrow" />
          </a>
          <button
            className={`tool menu-btn${nudge && !menuOpen ? " nudge" : ""}`}
            type="button"
            aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => {
              setNudge(false);
              setMenuOpen((o) => !o);
            }}
          >
            <span className="menu-btn-label" aria-hidden="true">
              {t.nav.menu}
            </span>
            {/* "none": the lines stretch to the header's cap height on phones (see CSS). */}
            <Icon
              name={menuOpen ? "x" : "menu"}
              preserveAspectRatio={menuOpen ? undefined : "none"}
            />
          </button>
        </div>
      </div>
      <SiteMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <FavoritesPanel />
    </header>
  );
}
