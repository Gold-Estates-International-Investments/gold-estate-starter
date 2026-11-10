import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { Building2, LayoutDashboard, LogOut, UserCog, Users } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { PmsAuthProvider, usePmsAuth } from "@/lib/pms/auth";
import { ROLE_LABELS } from "@/lib/pms/db";
import { cn } from "@/lib/utils";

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
    <div className="flex min-h-screen bg-paper text-ink">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}

const NAV = [
  { to: "/pms-admin", label: "Overzicht", icon: LayoutDashboard, exact: true },
  { to: "/pms-admin/panden", label: "Panden", icon: Building2, exact: false },
  { to: "/pms-admin/gebruikers", label: "Gebruikers", icon: Users, exact: false },
  { to: "/pms-admin/account", label: "Mijn account", icon: UserCog, exact: false },
] as const;

function Sidebar() {
  const auth = usePmsAuth();
  return (
    <aside className="sticky top-0 flex h-screen w-16 shrink-0 flex-col bg-ink text-white md:w-60">
      <div className="px-4 py-5">
        <img
          src="/assets/logo-negative.svg"
          alt="Gold Estates International Investments"
          width={482}
          height={89}
          className="hidden h-auto w-full md:block"
        />
        <div className="mt-2 hidden text-xs tracking-[0.15em] text-white/60 md:block">PMS</div>
        <div className="text-center text-sm font-semibold text-gold md:hidden">GE</div>
      </div>
      <nav className="flex-1 space-y-1 px-2">
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.exact }}
            className="flex items-center gap-3 px-3 py-2 text-sm text-white/75 hover:bg-white/10 hover:text-white"
            activeProps={{ className: "bg-white/10 !text-white" }}
          >
            <item.icon className="size-4 shrink-0" />
            <span className="hidden md:inline">{item.label}</span>
          </Link>
        ))}
      </nav>
      <div className="border-t border-white/10 px-4 py-4 text-xs">
        <div className="hidden truncate md:block">
          {auth.profile?.full_name || auth.profile?.email}
        </div>
        <div className="hidden text-white/50 md:block">
          {auth.roles.map((r) => ROLE_LABELS[r]).join(", ")}
        </div>
        <button
          type="button"
          onClick={() => void auth.signOut()}
          className={cn("mt-2 flex items-center gap-2 text-white/70 hover:text-white")}
        >
          <LogOut className="size-4" />
          <span className="hidden md:inline">Uitloggen</span>
        </button>
      </div>
    </aside>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}
