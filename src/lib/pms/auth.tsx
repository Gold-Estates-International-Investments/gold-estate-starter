import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { db, type AppRole, type Profile } from "./db";

export interface PmsAuth {
  /** False until the browser has restored the session. */
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  roles: AppRole[];
  /** Has at least one role and an active profile. */
  isStaff: boolean;
  isAdmin: boolean;
  /** Admin or employee. */
  isEditor: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const PmsAuthContext = createContext<PmsAuth | null>(null);

export function PmsAuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);

  async function load(next: Session | null) {
    setSession(next);
    if (!next) {
      setProfile(null);
      setRoles([]);
      setReady(true);
      return;
    }
    const userId = next.user.id;
    const [profileRes, rolesRes] = await Promise.all([
      db.from("profiles").select("*").eq("id", userId).maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", userId),
    ]);
    setProfile((profileRes.data as Profile | null) ?? null);
    setRoles(((rolesRes.data as { role: AppRole }[] | null) ?? []).map((r) => r.role));
    setReady(true);
  }

  useEffect(() => {
    let active = true;
    db.auth.getSession().then(({ data }) => {
      if (active) void load(data.session);
    });
    const { data: sub } = db.auth.onAuthStateChange((_event, next) => {
      if (active) void load(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const activeProfile = profile?.active ?? false;
  const value: PmsAuth = {
    ready,
    session,
    profile,
    roles,
    isStaff: activeProfile && roles.length > 0,
    isAdmin: activeProfile && roles.includes("admin"),
    isEditor: activeProfile && (roles.includes("admin") || roles.includes("employee")),
    refresh: async () => {
      const { data } = await db.auth.getSession();
      await load(data.session);
    },
    signOut: async () => {
      await db.auth.signOut();
    },
  };

  return <PmsAuthContext.Provider value={value}>{children}</PmsAuthContext.Provider>;
}

export function usePmsAuth(): PmsAuth {
  const ctx = useContext(PmsAuthContext);
  if (!ctx) throw new Error("usePmsAuth must be used inside <PmsAuthProvider>");
  return ctx;
}
