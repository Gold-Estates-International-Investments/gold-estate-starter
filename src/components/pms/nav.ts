import {
  Building2,
  CalendarClock,
  Coins,
  Newspaper,
  Landmark,
  LayoutDashboard,
  Mail,
  MapPinned,
  Megaphone,
  Rss,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Every PMS section. `motion` picks the hover animation in src/pms.css.
 * The header bar shows the three sections used last (per browser); every section is in
 * the "Menu" panel. `pinned` is no longer used. `soon` items are planned and not clickable.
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
  },
  {
    key: "properties",
    to: "/pms-admin/panden",
    label: "Panden",
    icon: Building2,
    motion: "bounce",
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
  },
  {
    key: "blog",
    to: "/pms-admin/blog",
    label: "Blog",
    icon: Newspaper,
    motion: "pop",
  },
  {
    key: "seo",
    to: "/pms-admin/seo",
    label: "SEO & Content",
    icon: TrendingUp,
    motion: "pop",
  },
  {
    key: "towns",
    to: "/pms-admin/gemeenten",
    label: "Gemeenten",
    icon: MapPinned,
    motion: "bounce",
  },
  {
    key: "requests",
    to: "/pms-admin/aanvragen",
    label: "Aanvragen",
    icon: ShieldCheck,
    motion: "pulse",
  },
  {
    key: "meta",
    to: "/pms-admin/meta",
    label: "Meta-advertenties",
    icon: Megaphone,
    motion: "wiggle",
  },
  {
    key: "mail",
    to: "/pms-admin/e-mail",
    label: "E-mail",
    icon: Mail,
    motion: "pulse",
  },
  {
    key: "developers",
    to: "/pms-admin/ontwikkelaars",
    label: "Ontwikkelaars",
    icon: Landmark,
    motion: "bounce",
  },
  {
    key: "feeds",
    to: "/pms-admin/feeds",
    label: "Feeds",
    icon: Rss,
    motion: "pulse",
  },
  {
    key: "costs",
    to: "/pms-admin/kosten",
    label: "Kosten",
    icon: Coins,
    motion: "pulse",
    adminOnly: true,
  },
  {
    key: "planning",
    to: "/pms-admin/planning",
    label: "Planning",
    icon: CalendarClock,
    motion: "spin",
    adminOnly: true,
  },
  {
    key: "users",
    to: "/pms-admin/gebruikers",
    label: "Gebruikers",
    icon: Users,
    motion: "wiggle",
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
// Four, so three remain besides the overview.
const RECENT_MAX = 4;
/** Shown in the bar before anything was used in this browser. */
export const DEFAULT_RECENT = ["properties", "projects", "blog"];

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
