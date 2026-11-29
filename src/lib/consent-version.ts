/**
 * The version of the consent text in the forms (i18n talk.consent). Change it when the text
 * changes: every lead keeps the version, language and exact text it agreed to (db/pms/078).
 */
export const CONSENT_VERSION = "2026-11-29";

/** The consent text without the link markers. */
export const consentPlain = (text: string) =>
  text.replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\{\{([^}]+)\}\}/g, "$1");
