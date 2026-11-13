import {
  Building2,
  FileText,
  Newspaper,
  Landmark,
  LayoutDashboard,
  Rss,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Every PMS section. `motion` picks the hover animation in src/pms.css.
 * `pinned` items always show in the header bar; the others appear there once
 * they have been used recently. `soon` items are planned and not clickable.
 */
export interface PmsNavItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  motion: "pop" | "bounce" | "pulse" | "wiggle" | "spin";
  exact?: boolean;
  pinned?: boolean;
  soon?: boolean;
  adminOnly?: boolean;
  /** Sub-pages, shown in a small drop-down in the bar and indented in the side panel. */
  children?: Array<{ to: string; label: string; icon: LucideIcon; exact?: boolean }>;
}

export const PMS_NAV: PmsNavItem[] = [
  {
    key: "overview",
    to: "/pms-admin",
    label: "Overzicht",
    icon: LayoutDashboard,
    motion: "pop",
    exact: true,
    pinned: true,
  },
  {
    key: "properties",
    to: "/pms-admin/panden",
    label: "Panden",
    icon: Building2,
    motion: "bounce",
    pinned: true,
    children: [
      { to: "/pms-admin/panden", label: "Alle panden", icon: Building2, exact: true },
      { to: "/pms-admin/panden/teksten", label: "Teksten", icon: Sparkles },
    ],
  },
  {
    key: "projects",
    to: "/pms-admin/projecten",
    label: "Projecten",
    icon: Landmark,
    motion: "bounce",
    pinned: true,
  },
  {
    key: "blog",
    to: "/pms-admin/blog",
    label: "Blog",
    icon: Newspaper,
    motion: "pop",
    pinned: true,
  },
  {
    key: "requests",
    to: "/pms-admin/aanvragen",
    label: "Aanvragen",
    icon: ShieldCheck,
    motion: "pulse",
    pinned: true,
  },
  {
    key: "feeds",
    to: "/pms-admin/feeds",
    label: "Feeds",
    icon: Rss,
    motion: "pulse",
    pinned: true,
  },
  {
    key: "documents",
    to: "/pms-admin/documenten",
    label: "Documenten",
    icon: FileText,
    motion: "pop",
    adminOnly: true,
  },
  {
    key: "users",
    to: "/pms-admin/gebruikers",
    label: "Gebruikers",
    icon: Users,
    motion: "wiggle",
    pinned: true,
    adminOnly: true,
  },
  {
    key: "account",
    to: "/pms-admin/account",
    label: "Mijn profiel",
    icon: UserCog,
    motion: "spin",
  },
];

export function matchNav(pathname: string): PmsNavItem | undefined {
  const path = pathname.replace(/\/$/, "") || "/";
  return [...PMS_NAV]
    .reverse()
    .find((n) => (n.exact ? path === n.to : path === n.to || path.startsWith(`${n.to}/`)));
}

const RECENT_KEY = "pms.recent";
const RECENT_MAX = 3;

/** Recently used sections (per browser). Storage can be unavailable; that is fine. */
export function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

export function pushRecent(key: string): string[] {
  const next = [key, ...readRecent().filter((k) => k !== key)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: recent items just are not remembered.
  }
  return next;
}
