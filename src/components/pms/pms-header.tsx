import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, ExternalLink, LogOut, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { ROLE_LABELS } from "@/lib/pms/db";
import { PmsAvatar } from "./avatar";
import { PMS_NAV, matchNav, pushRecent, readRecent, type PmsNavItem } from "./nav";

/**
 * PMS header: the site's white bar with the logo, a tool bar with the pinned
 * and recently used sections, and a compact side panel behind "Menu".
 */
export function PmsHeader() {
  const auth = usePmsAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const current = matchNav(pathname);

  const allowed = PMS_NAV.filter((n) => !n.adminOnly || auth.isAdmin);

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

  // Bar: pinned sections first, then recently used ones that are not pinned.
  const pinned = allowed.filter((n) => n.pinned);
  const recentItems = recent
    .map((k) => allowed.find((n) => n.key === k && !n.pinned && !n.soon))
    .filter((n): n is PmsNavItem => Boolean(n));

  return (
    <>
      <header className="site-header">
        <div className="wrap header-row !grid-cols-[auto_1fr_auto]">
          <Link to="/pms-admin" className="logo" aria-label="PMS overzicht">
            <img
              src="/assets/logo-positive.svg"
              alt="Gold Estates International Investments"
              width={482}
              height={89}
            />
          </Link>

          <nav className="pms-bar" aria-label="Snelmenu">
            {pinned.map((item) => (
              <BarLink key={item.key} item={item} />
            ))}
            {recentItems.length > 0 && <span className="pms-bar-sep" aria-hidden="true" />}
            {recentItems.map((item) => (
              <BarLink key={item.key} item={item} recent />
            ))}
          </nav>

          <div className="header-tools">
            <Link
              to="/pms-admin/account"
              className="tool pms-avatar-tool"
              aria-label="Mijn account"
              title={auth.session?.user.email}
            >
              <PmsAvatar
                url={auth.profile?.avatar_url}
                name={auth.profile?.full_name}
                email={auth.session?.user.email}
              />
            </Link>
            <button
              className="tool menu-btn pms-menu-btn"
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

        <nav className="pms-panel-nav" aria-label="Alle onderdelen">
          <div className="label px-5 pb-2 pt-5 text-muted-foreground">Onderdelen</div>
          {allowed.map((item) =>
            item.soon ? (
              <span key={item.key} className="pms-panel-link is-soon">
                <item.icon className="pms-ico" aria-hidden="true" />
                <span className="flex-1">{item.label}</span>
                <span className="pms-soon">Binnenkort</span>
              </span>
            ) : (
              <PanelGroup key={item.key} item={item} pathname={pathname} />
            ),
          )}
        </nav>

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

/** Side-panel entry; items with sub-pages fold open (open by default when you are in that section). */
function PanelGroup({ item, pathname }: { item: PmsNavItem; pathname: string }) {
  const inSection = pathname === item.to || pathname.startsWith(`${item.to}/`);
  const [open, setOpen] = useState(inSection);
  useEffect(() => {
    if (inSection) setOpen(true);
  }, [inSection]);

  const link = (
    <Link
      to={item.to}
      activeOptions={{ exact: Boolean(item.exact) }}
      activeProps={{ className: "is-active" }}
      className={`pms-panel-link motion-${item.motion} flex-1`}
    >
      <item.icon className="pms-ico" aria-hidden="true" />
      <span className="flex-1">{item.label}</span>
    </Link>
  );
  if (!item.children?.length) return link;

  return (
    <div className={`pms-panel-group${open ? " is-open" : ""}`}>
      <div className="flex items-stretch">
        {link}
        <button
          type="button"
          className="pms-panel-toggle"
          aria-expanded={open}
          aria-label={open ? `${item.label} dichtklappen` : `${item.label} openklappen`}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown className="size-4" />
        </button>
      </div>
      {open && (
        <div className="pms-panel-sub">
          {item.children.map((c) => (
            <Link
              key={c.to}
              to={c.to}
              activeOptions={{ exact: Boolean(c.exact) }}
              activeProps={{ className: "is-active" }}
              className="pms-panel-sublink motion-pop"
            >
              <c.icon className="pms-ico" aria-hidden="true" />
              <span className="flex-1">{c.label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
