import { Link, useRouterState } from "@tanstack/react-router";
import { ExternalLink, LogOut, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { ROLE_LABELS } from "@/lib/pms/db";
import { PmsAvatar } from "./avatar";
import {
  DEFAULT_RECENT,
  PMS_NAV,
  matchNav,
  navAllowed,
  pushRecent,
  readRecent,
  type PmsNavItem,
} from "./nav";
import { navBadges, usePulse } from "@/lib/pms/pulse";
import { GroupedNav } from "./grouped-nav";
import { RewriteIndicator } from "./rewrite-progress";

/**
 * PMS header: the site's white bar with the logo, the three sections used last, and a
 * compact side panel behind "Menu" with every section, grouped, with counts. A red dot on
 * "Menu" says something in the panel needs attention.
 */
export function PmsHeader() {
  const auth = usePmsAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const current = matchNav(pathname);
  const pulse = usePulse(auth.isAdmin);
  const alert = Object.values(navBadges(pulse.data)).some((b) => b.alert);

  const allowed = PMS_NAV.filter((n) => navAllowed(auth, n));

  // Remember the section that was opened; close the panel on navigation.
  useEffect(() => {
    setOpen(false);
    setRecent(current && !current.soon ? pushRecent(current.key) : readRecent());
  }, [current]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Bar: the three sections used last (the logo leads to the overview); the rest is in "Menu".
  const recentItems = [...recent, ...DEFAULT_RECENT]
    .filter((k, i, all) => k !== "overview" && all.indexOf(k) === i)
    .map((k) => allowed.find((n) => n.key === k && !n.soon))
    .filter((n): n is PmsNavItem => Boolean(n))
    .slice(0, 3);

  return (
    <>
      <header className="site-header">
        <div className="wrap header-row !grid-cols-[auto_minmax(0,1fr)_auto]">
          <Link to="/pms-admin" className="logo" aria-label="PMS overzicht">
            <img
              src="/assets/logo-positive.svg"
              alt="Gold Estates International Investments"
              width={482}
              height={89}
            />
          </Link>

          <nav className="pms-bar" aria-label="Snelmenu">
            {recentItems.map((item) => (
              <BarLink key={item.key} item={item} />
            ))}
          </nav>

          <div className="header-tools">
            <RewriteIndicator />
            <Link
              to="/pms-admin/account"
              className="tool pms-avatar-tool"
              aria-label="Mijn profiel"
              title={auth.session?.user.email}
            >
              <PmsAvatar
                url={auth.profile?.avatar_url}
                name={auth.profile?.full_name}
                email={auth.session?.user.email}
              />
            </Link>
            <button
              className="tool menu-btn pms-menu-btn relative"
              type="button"
              aria-label={open ? "Menu sluiten" : "Menu openen"}
              aria-expanded={open}
              aria-controls="pms-panel"
              onClick={() => setOpen((o) => !o)}
            >
              <span className="menu-btn-label hidden sm:inline" aria-hidden="true">
                Menu
              </span>
              {open ? <X className="size-6" /> : <Menu className="size-6" />}
              {alert && !open ? (
                <span
                  className="absolute right-1 top-1 size-2.5 rounded-full bg-[#b3261e]"
                  aria-label="Er vraagt iets aandacht"
                />
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <div
        className={`pms-panel-backdrop${open ? " open" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="pms-panel"
        className={`pms-panel${open ? " open" : ""}`}
        aria-label="Menu"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="pms-panel-user">
          <PmsAvatar
            size="lg"
            url={auth.profile?.avatar_url}
            name={auth.profile?.full_name}
            email={auth.session?.user.email}
          />
          <div className="min-w-0">
            <div className="truncate font-semibold">{auth.profile?.full_name || "—"}</div>
            <div className="truncate text-xs text-muted-foreground">{auth.session?.user.email}</div>
            <div className="label mt-1 !text-[10px] text-gold-ink">
              {auth.roles.map((r) => ROLE_LABELS[r]).join(", ")}
            </div>
          </div>
        </div>

        <div className="pms-panel-nav">
          <GroupedNav variant="panel" />
        </div>

        <div className="pms-panel-foot">
          <a href="/" target="_blank" rel="noreferrer" className="pms-panel-link motion-nudge">
            <ExternalLink className="pms-ico" aria-hidden="true" />
            <span className="flex-1">Website bekijken</span>
          </a>
          <button
            type="button"
            onClick={() => void auth.signOut()}
            className="pms-panel-link motion-nudge w-full text-left"
          >
            <LogOut className="pms-ico" aria-hidden="true" />
            <span className="flex-1">Uitloggen</span>
          </button>
        </div>
      </aside>
    </>
  );
}

function BarLink({ item, recent = false }: { item: PmsNavItem; recent?: boolean }) {
  if (item.soon) return null;
  const link = (
    <Link
      to={item.to}
      activeOptions={{ exact: Boolean(item.exact) }}
      activeProps={{ className: "is-active" }}
      className={`pms-bar-link motion-${item.motion}${recent ? " is-recent" : ""}`}
      title={recent ? `${item.label} (recent)` : item.label}
    >
      <item.icon className="pms-ico" aria-hidden="true" />
      <span className="pms-bar-label">{item.label}</span>
    </Link>
  );
  if (!item.children?.length) return link;
  return (
    <div className="pms-bar-item">
      {link}
      <ul className="pms-bar-menu" role="menu" aria-label={item.label}>
        {item.children.map((c) => (
          <li key={c.to} role="none">
            <Link
              to={c.to}
              role="menuitem"
              activeOptions={{ exact: Boolean(c.exact) }}
              activeProps={{ className: "is-active" }}
              className="pms-bar-menu-link"
            >
              <c.icon className="pms-ico" aria-hidden="true" />
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
