/**
 * Extra rights per user in the PMS (db/pms/102_permissions.sql). A role stays the base
 * (admin, employee, agent or none); an admin can add single rights on top, so a task can be
 * handed over without making someone a full admin. An admin has every right.
 *
 * A new right: add a line here, then check it where it is used (nav item `permission`,
 * `assertPermission` on the server, `private.has_permission` in database rules).
 */
export const PERMISSIONS = [
  {
    key: "costs",
    label: "Kosten bekijken",
    description: "PMS → Kosten: wat AI, imports en tools kosten.",
  },
  {
    key: "planning",
    label: "Planning beheren",
    description: "PMS → Planning: geplande nachttaken bekijken, verzetten en starten.",
  },
  {
    key: "signatures",
    label: "Handtekeningen van het team",
    description:
      "De e-mailhandtekening van iedereen invullen en aanpassen, en uitnodigingen sturen.",
  },
  {
    key: "shortlinks",
    label: "Shortlinks beheren",
    description: "PMS → Shortlinks: links op goldestat.es maken, wijzigen en de klikken bekijken.",
  },
  {
    key: "team_create",
    label: "Teamleden aanmaken",
    description:
      "Nieuwe teamleden laten aanmaken via Claude (Workspace, GOAT, XMS). Kies welke GOAT-rollen.",
  },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

/** GOAT roles that the "team_create" right can give. super_admin is never allowed. */
export const GOAT_ROLES = [
  { key: "employee", label: "Medewerker" },
  { key: "manager", label: "Manager" },
  { key: "admin", label: "Admin" },
] as const;

export type GoatRole = (typeof GOAT_ROLES)[number]["key"];

export interface UserPermission {
  user_id: string;
  permission: PermissionKey;
  options: { goat_roles?: GoatRole[] } | null;
}

export function permissionLabel(key: string): string {
  return PERMISSIONS.find((p) => p.key === key)?.label ?? key;
}
