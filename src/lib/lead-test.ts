/**
 * Same rule as private.lead_is_test (db/pms/082): addresses of the team (gold-estates.*,
 * xms-marketing.com), test and example addresses, names with "test". Used to keep test leads
 * out of the GA4 conversions (generate_lead), as the PMS already keeps them out of its figures.
 */
export function isTestLead(name: string | null | undefined, email: string | null | undefined) {
  return (
    /(@test\.|^test|@example\.|@gold-estates\.|@xms-marketing\.com$|^gidsdownload@)/i.test(
      email ?? "",
    ) || /(^|\s)test(\s|$)|gids downloaden/i.test(name ?? "")
  );
}
