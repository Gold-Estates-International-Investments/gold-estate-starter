/**
 * The owner of the PMS. A few things are for the owner alone, not for every admin (Drive access,
 * a login link for the owner's own account). Fixed in the code on purpose: the table
 * pms_bootstrap_admins can be changed by any admin.
 */
export const OWNER_EMAIL = "bruno@gold-estates.be";

export function isOwnerEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === OWNER_EMAIL;
}
