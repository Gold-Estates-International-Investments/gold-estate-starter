import { DbMeter } from "@/components/pms/db-meter";
import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { PmsHeader } from "@/components/pms/pms-header";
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
  const path = pathname.replace(/\/$/, "");
  const onLogin = path === "/pms-admin/login";
  // Every logged-in team member may fill in their own e-mail signature, also without a PMS
  // role (the database only shows them their own row).
  const signaturesOnly = path === "/pms-admin/email-signatures" || path === "/pms-admin/account";

  useEffect(() => {
    if (auth.ready && !auth.session && !onLogin) {
      void navigate({ to: "/pms-admin/login", replace: true });
    }
  }, [auth.ready, auth.session, onLogin, navigate]);

  if (onLogin) return <Outlet />;

  if (!auth.ready || !auth.session) {
    return <Centered>Laden…</Centered>;
  }

  if (!auth.isStaff && signaturesOnly) {
    return (
      <div className="pms-root min-h-screen bg-paper text-ink">
        <div className="wrap flex items-center justify-between py-4 text-sm">
          <span className="font-medium">Gold Estates | International Investments</span>
          <span className="flex gap-4">
            <Link to="/pms-admin/account" className="underline-offset-4 hover:underline">
              Wachtwoord
            </Link>
            <button
              type="button"
              onClick={() => void auth.signOut()}
              className="underline-offset-4 hover:underline"
            >
              Uitloggen
            </button>
          </span>
        </div>
        <main className="pms-apple">
          <Outlet />
        </main>
      </div>
    );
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
          <Link
            to="/pms-admin/email-signatures"
            className="mt-4 inline-block text-sm underline underline-offset-4"
          >
            Naar mijn e-mailhandtekening
          </Link>
          <br />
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
      <main className="pms-apple pt-[72px]">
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
