import { isOwnerEmail } from "@/lib/pms/owner";
import type { PermissionKey } from "@/lib/pms/permissions";
import {
  Smartphone,
  Building2,
  CalendarClock,
  Coins,
  FolderLock,
  Newspaper,
  Landmark,
  LayoutDashboard,
  Link2,
  Mail,
  Signature,
  MapPinned,
  Megaphone,
  Rss,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCog,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Every PMS section. `motion` picks the hover animation in src/pms.css.
 * The header bar shows the three sections used last (per browser); every section is in
 * the "Menu" panel. `pinned` is no longer used. `soon` items are planned and not clickable.
 */
/** The five jobs the menu is grouped by (sidebar on a laptop, "Menu" panel on a phone). */
export const PMS_GROUPS = [
  { key: "start", label: "Overzicht" },
  { key: "leads", label: "Leads & aanvragen" },
  { key: "stock", label: "Aanbod" },
  { key: "growth", label: "Groei" },
  { key: "admin", label: "Beheer" },
] as const;
export type PmsGroup = (typeof PMS_GROUPS)[number]["key"];

export interface PmsNavItem {
  key: string;
  group: PmsGroup;
  to: string;
  label: string;
  icon: LucideIcon;
  motion: "pop" | "bounce" | "pulse" | "wiggle" | "spin";
  exact?: boolean;
  pinned?: boolean;
  soon?: boolean;
  adminOnly?: boolean;
  /** With adminOnly: also shown to someone with this right (PMS → Gebruikers → Rechten). */
  permission?: PermissionKey;
  /** Only for the owner (src/lib/pms/owner.ts), not for other admins. */
  ownerOnly?: boolean;
  /** Sub-pages, shown in a small drop-down in the bar and indented in the side panel. */
  children?: Array<{ to: string; label: string; icon: LucideIcon; exact?: boolean }>;
}

export const PMS_NAV: PmsNavItem[] = [
  {
    key: "overview",
    group: "start",
    to: "/pms-admin",
    label: "Overzicht",
    icon: LayoutDashboard,
    motion: "pop",
    exact: true,
  },
  {
    key: "properties",
    group: "stock",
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
    group: "stock",
    to: "/pms-admin/projecten",
    label: "Projecten",
    icon: Landmark,
    motion: "bounce",
  },
  {
    key: "blog",
    group: "growth",
    to: "/pms-admin/blog",
    label: "Blog",
    icon: Newspaper,
    motion: "pop",
  },
  {
    key: "seo",
    group: "growth",
    to: "/pms-admin/seo",
    label: "SEO & content",
    icon: TrendingUp,
    motion: "pop",
  },
  {
    key: "towns",
    group: "growth",
    to: "/pms-admin/gemeenten",
    label: "Gemeenten",
    icon: MapPinned,
    motion: "bounce",
  },
  {
    key: "requests",
    group: "leads",
    to: "/pms-admin/aanvragen",
    label: "Aanvragen",
    icon: ShieldCheck,
    motion: "pulse",
  },
  {
    key: "meta",
    group: "leads",
    to: "/pms-admin/meta",
    label: "Meta-advertenties",
    icon: Megaphone,
    motion: "wiggle",
    children: [
      { to: "/pms-admin/meta", label: "Advertenties", icon: Megaphone, exact: true },
      { to: "/pms-admin/meta/campagnes", label: "Campagne-preview", icon: Smartphone },
      { to: "/pms-admin/meta/kosten", label: "Kosten", icon: Coins },
    ],
  },
  {
    key: "mail",
    group: "leads",
    to: "/pms-admin/e-mail",
    label: "E-mail",
    icon: Mail,
    motion: "pulse",
  },
  {
    key: "signatures",
    group: "admin",
    to: "/pms-admin/email-signatures",
    label: "E-mailhandtekening",
    icon: Signature,
    motion: "wiggle",
  },
  {
    key: "developers",
    group: "stock",
    to: "/pms-admin/ontwikkelaars",
    label: "Ontwikkelaars",
    icon: Landmark,
    motion: "bounce",
  },
  {
    key: "feeds",
    group: "stock",
    to: "/pms-admin/feeds",
    label: "Feeds",
    icon: Rss,
    motion: "pulse",
  },
  {
    key: "shortlinks",
    group: "growth",
    to: "/pms-admin/shortlinks",
    label: "Shortlinks",
    icon: Link2,
    motion: "wiggle",
    adminOnly: true,
    permission: "shortlinks",
  },
  {
    key: "costs",
    group: "admin",
    to: "/pms-admin/kosten",
    label: "Kosten",
    icon: Coins,
    motion: "pulse",
    adminOnly: true,
    permission: "costs",
  },
  {
    key: "planning",
    group: "admin",
    to: "/pms-admin/planning",
    label: "Planning",
    icon: CalendarClock,
    motion: "spin",
    adminOnly: true,
    permission: "planning",
  },
  {
    key: "users",
    group: "admin",
    to: "/pms-admin/gebruikers",
    label: "Gebruikers",
    icon: Users,
    motion: "wiggle",
    adminOnly: true,
  },
  {
    key: "drive",
    group: "admin",
    to: "/pms-admin/drive-toegangen",
    label: "Drive-toegangen",
    icon: FolderLock,
    motion: "pop",
    ownerOnly: true,
  },
  {
    key: "blockers",
    group: "admin",
    to: "/pms-admin/wie-mag-blokkeren",
    label: "Wie mag blokkeren",
    icon: UserX,
    motion: "pop",
    ownerOnly: true,
  },
  {
    key: "account",
    group: "admin",
    to: "/pms-admin/account",
    label: "Mijn profiel",
    icon: UserCog,
    motion: "spin",
  },
];

/** The sections of one group, in menu order. */
export function navGroup(items: PmsNavItem[], group: PmsGroup): PmsNavItem[] {
  const order = [
    "overview",
    "requests",
    "meta",
    "mail",
    "properties",
    "projects",
    "developers",
    "feeds",
    "seo",
    "blog",
    "towns",
    "shortlinks",
    "costs",
    "planning",
    "users",
    "drive",
    "blockers",
    "signatures",
    "account",
  ];
  return items
    .filter((n) => n.group === group)
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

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

/** Nav items this user may see. */
export function navAllowed(
  auth: {
    isAdmin: boolean;
    can: (p: PermissionKey) => boolean;
    session: { user: { email?: string | undefined } } | null;
  },
  item: PmsNavItem,
): boolean {
  if (item.ownerOnly) return isOwnerEmail(auth.session?.user.email);
  return !item.adminOnly || auth.isAdmin || (item.permission ? auth.can(item.permission) : false);
}
