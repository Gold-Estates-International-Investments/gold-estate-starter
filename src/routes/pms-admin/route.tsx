import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { PmsAuthProvider, usePmsAuth } from "@/lib/pms/auth";
import { ROLE_LABELS } from "@/lib/pms/db";

/**
 * Gold Estates PMS — everything under /pms-admin.
 * Login is handled in the browser (Cloud auth); data access is enforced by
 * row level security in the database, not by this layout.
 */
export const Route = createFileRoute("/pms-admin")({
  head: () => ({
    meta: [{ title: "PMS — Gold Estates" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: PmsLayout,
});

function PmsLayout() {
  return (
    <PmsAuthProvider>
      <PmsGate />
    </PmsAuthProvider>
  );
}

function PmsGate() {
  const auth = usePmsAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const onLogin = pathname.replace(/\/$/, "") === "/pms-admin/login";

  useEffect(() => {
    if (auth.ready && !auth.session && !onLogin) {
      void navigate({ to: "/pms-admin/login", replace: true });
    }
  }, [auth.ready, auth.session, onLogin, navigate]);

  if (onLogin) return <Outlet />;

  if (!auth.ready || !auth.session) {
    return <Centered>Laden…</Centered>;
  }

  if (!auth.isStaff) {
    return (
      <Centered>
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-semibold">Nog geen toegang</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Je bent ingelogd als {auth.session.user.email}, maar je account heeft nog geen rol.
            Vraag een beheerder om je toegang te geven.
          </p>
          <button
            type="button"
            onClick={() => void auth.signOut()}
            className="mt-6 text-sm underline underline-offset-4"
          >
            Uitloggen
          </button>
        </div>
      </Centered>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <PmsHeader />
      <main className="pt-[72px]">
        <Outlet />
      </main>
    </div>
  );
}

/** Menu items. "soon" items are planned and shown greyed out. */
const NAV: Array<{ to: string; label: string; exact: boolean; soon?: boolean }> = [
  { to: "/pms-admin", label: "Overzicht", exact: true },
  { to: "/pms-admin/panden", label: "Panden", exact: false },
  { to: "/pms-admin/feeds", label: "Feeds", exact: false, soon: true },
  { to: "/pms-admin/gebruikers", label: "Gebruikers", exact: false },
  { to: "/pms-admin/account", label: "Mijn account", exact: false },
];

/**
 * Same header as the public site: logo left, a hamburger "Menu" right that opens a
 * full-width menu. Reuses the site's header and menu styles (src/departures.css).
 */
function PmsHeader() {
  const auth = usePmsAuth();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = [...NAV]
    .reverse()
    .find((n) => (n.exact ? pathname.replace(/\/$/, "") === n.to : pathname.startsWith(n.to)));

  // Close on navigation and on Escape; lock page scroll while open (site behaviour).
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("menu-open");
    };
  }, [open]);

  return (
    <header className={`site-header${open ? " is-menu-open" : ""}`}>
      <div className="wrap header-row">
        <Link to="/pms-admin" className="logo" aria-label="PMS overzicht">
          <img
            src="/assets/logo-positive.svg"
            alt="Gold Estates International Investments"
            width={482}
            height={89}
          />
        </Link>
        <div className="header-note">
          <span className="label">PMS</span>
          <span className="hidden truncate sm:inline">{current?.label}</span>
        </div>
        <div className="header-tools">
          <Link
            to="/pms-admin/account"
            className="tool hidden !w-auto px-5 md:!flex md:items-center"
          >
            <span className="max-w-[220px] truncate text-[13px] font-semibold tracking-normal">
              {auth.profile?.full_name || auth.session?.user.email}
            </span>
          </Link>
          <button
            className="tool menu-btn"
            type="button"
            aria-label={open ? "Menu sluiten" : "Menu openen"}
            aria-expanded={open}
            aria-controls="pms-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <span className="menu-btn-label" aria-hidden="true">
              Menu
            </span>
            <Icon name={open ? "x" : "menu"} />
          </button>
        </div>
      </div>

      <div
        id="pms-menu"
        className={`site-menu${open ? " open" : ""}`}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="site-menu-body">
          <nav className="site-menu-nav" aria-label="PMS">
            {NAV.map((item, i) =>
              item.soon ? (
                <span
                  key={item.to}
                  style={{ transitionDelay: open ? `${80 + i * 40}ms` : "0ms" }}
                  className="flex min-h-[72px] items-center justify-between border-b border-line text-[40px] font-light tracking-[-0.03em] text-ink/30"
                >
                  <span>{item.label}</span>
                  <span className="label !text-ink/40">Binnenkort</span>
                </span>
              ) : (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: item.exact }}
                  activeProps={{ className: "text-gold-ink" }}
                  style={{ transitionDelay: open ? `${80 + i * 40}ms` : "0ms" }}
                  onClick={() => setOpen(false)}
                >
                  <span>{item.label}</span>
                  <Icon name="arrow" />
                </Link>
              ),
            )}
          </nav>
          <div className="site-menu-col">
            <h3 className="label">Ingelogd als</h3>
            <ul>
              <li className="py-2 text-[17px]">{auth.profile?.full_name || "—"}</li>
              <li className="py-2 text-[15px] text-muted-foreground">{auth.session?.user.email}</li>
              <li className="py-2 text-[15px] text-muted-foreground">
                {auth.roles.map((r) => ROLE_LABELS[r]).join(", ")}
              </li>
            </ul>
          </div>
          <div className="site-menu-col">
            <h3 className="label">Website</h3>
            <ul>
              <li>
                <a href="/" target="_blank" rel="noreferrer">
                  Website bekijken
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="site-menu-foot">
          <div className="site-menu-foot-inner">
            <button type="button" className="btn btn-ink" onClick={() => void auth.signOut()}>
              Uitloggen <Icon name="arrow" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}
