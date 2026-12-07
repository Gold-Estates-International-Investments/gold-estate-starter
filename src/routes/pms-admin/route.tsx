import { DbMeter } from "@/components/pms/db-meter";
import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { GroupedNav } from "@/components/pms/grouped-nav";
import { PmsHeader } from "@/components/pms/pms-header";
import { ExternalLink, LogOut } from "lucide-react";
import { OpsAlerts } from "@/components/pms/ops-alerts";
import { PmsAuthProvider, usePmsAuth } from "@/lib/pms/auth";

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
    <div className="pms-root min-h-screen bg-paper text-ink">
      <PmsHeader />
      <aside className="pms-side" aria-label="Menu">
        <GroupedNav variant="side" />
        <div className="pms-side-foot">
          <a href="/" target="_blank" rel="noreferrer" className="pms-gnav-link">
            <ExternalLink className="pms-ico" aria-hidden="true" />
            <span className="flex-1">Website bekijken</span>
          </a>
          <button
            type="button"
            onClick={() => void auth.signOut()}
            className="pms-gnav-link w-full text-left"
          >
            <LogOut className="pms-ico" aria-hidden="true" />
            <span className="flex-1">Uitloggen</span>
          </button>
        </div>
      </aside>
      <main className="pms-main pt-[72px]">
        <OpsAlerts />
        <Outlet />
      </main>
      {auth.isAdmin && <DbMeter />}
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}
