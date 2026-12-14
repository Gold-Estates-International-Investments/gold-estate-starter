/**
 * Same rule as private.lead_is_test (db/pms/101): addresses of the team (gold-estates.*,
 * goldestates.*, xms-marketing.com) and Bruno's own test domains, test and example addresses,
 * "test" with a number anywhere in the name or address (test6, paginatest5, favostest5),
 * and made-up phone numbers (123456789, seven equal digits, the UK drama range 07700 900).
 * Used to keep test leads out of the GA4 conversions (generate_lead), as the PMS already keeps
 * them out of its figures.
 */
const TEST_EMAIL =
  /(@test\.|^test|test\d|[._+-]test@|@example\.|@gold-estates\.|@goldestates\.|@xms-marketing\.com$|@brosjkie\.|@brunointeresse\.|^gidsdownload@)/i;
const TEST_NAME = /(^|\s)test\d*(\s|$)|test\d|gids downloaden/i;
const TEST_PHONE = /123456789|(\d)\1{6}|447700900/;

export function isTestLead(
  name: string | null | undefined,
  email: string | null | undefined,
  phone?: string | null,
) {
  return (
    TEST_EMAIL.test(email ?? "") ||
    TEST_NAME.test(name ?? "") ||
    TEST_PHONE.test((phone ?? "").replace(/\D/g, ""))
  );
}
