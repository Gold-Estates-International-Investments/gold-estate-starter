import type { Session } from "@supabase/supabase-js";
import { markInternalBrowser } from "@/lib/trackers";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { db, type AppRole, type Profile } from "./db";
import type { PermissionKey } from "./permissions";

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
  /** Extra rights given to this user (PMS → Gebruikers → Rechten). */
  permissions: PermissionKey[];
  /** Admin, or active staff with this right. */
  can: (permission: PermissionKey) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const PmsAuthContext = createContext<PmsAuth | null>(null);

// Profile and roles, kept for this browser tab after the first load (fetched once per login,
// not on every page or token refresh). The database still checks every request (RLS).
const CACHE = "pms.auth.v2";
type Cached = {
  userId: string;
  profile: Profile | null;
  roles: AppRole[];
  permissions: PermissionKey[];
};
function readCache(userId: string): Cached | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE) ?? "null") as Cached | null;
    return c?.userId === userId ? c : null;
  } catch {
    return null;
  }
}
function writeCache(c: Cached | null) {
  try {
    if (c) sessionStorage.setItem(CACHE, JSON.stringify(c));
    else sessionStorage.removeItem(CACHE);
  } catch {
    // Storage blocked: fetched again next time.
  }
}

export function PmsAuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [permissions, setPermissions] = useState<PermissionKey[]>([]);
  // The user whose profile and roles are loaded (or being loaded).
  const loadedFor = useRef<string | null>(null);

  async function load(next: Session | null, force = false) {
    setSession(next);
    if (!next) {
      loadedFor.current = null;
      writeCache(null);
      setProfile(null);
      setRoles([]);
      setPermissions([]);
      setReady(true);
      return;
    }
    const userId = next.user.id;
    // Same user (start-up, token refresh, focus): nothing to fetch again.
    if (!force && loadedFor.current === userId) return;
    loadedFor.current = userId;
    const cached = force ? null : readCache(userId);
    if (cached) {
      setProfile(cached.profile);
      setRoles(cached.roles);
      setPermissions(cached.permissions ?? []);
      setReady(true);
      return;
    }
    const [profileRes, rolesRes, permRes] = await Promise.all([
      db.from("profiles").select("*").eq("id", userId).maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", userId),
      // Before db/pms/102 runs the table is missing: then simply no extra rights.
      db
        .from("user_permissions" as never)
        .select("permission")
        .eq("user_id" as never, userId as never),
    ]);
    const nextProfile = (profileRes.data as Profile | null) ?? null;
    const nextRoles = ((rolesRes.data as { role: AppRole }[] | null) ?? []).map((r) => r.role);
    const nextPermissions = ((permRes.data as { permission: PermissionKey }[] | null) ?? []).map(
      (p) => p.permission,
    );
    if (!profileRes.error && !rolesRes.error)
      writeCache({ userId, profile: nextProfile, roles: nextRoles, permissions: nextPermissions });
    setProfile(nextProfile);
    setRoles(nextRoles);
    setPermissions(nextPermissions);
    setReady(true);
  }

  useEffect(() => {
    let active = true;
    // onAuthStateChange reports the stored session at start-up (INITIAL_SESSION) as well, so
    // no separate getSession() call is needed.
    const { data: sub } = db.auth.onAuthStateChange((_event, next) => {
      // A team browser: its form submissions on the site never count as GA4 conversions.
      if (next) markInternalBrowser();
      if (active) void load(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const activeProfile = profile?.active ?? false;
  const isStaff = activeProfile && roles.length > 0;
  const isAdmin = activeProfile && roles.includes("admin");
  const value: PmsAuth = {
    ready,
    session,
    profile,
    roles,
    isStaff,
    isAdmin,
    isEditor: activeProfile && (roles.includes("admin") || roles.includes("employee")),
    permissions,
    can: (permission) => isAdmin || (activeProfile && permissions.includes(permission)),
    refresh: async () => {
      const { data } = await db.auth.getSession();
      await load(data.session, true);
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
