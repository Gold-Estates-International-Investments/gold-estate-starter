import { Fragment } from "react";
import { legalPath, privacyPath, useI18n } from "@/i18n";

/**
 * The text of the one consent box in every form (contact, viewing, favourites, blog, guides,
 * landing pages): "[[terms]]" links to the legal page, "{{privacy policy}}" to the privacy
 * policy. Never ticked in advance. The server stores the exact text (src/lib/consent-version.ts).
 */
export function ConsentText() {
  const { t, locale } = useI18n();
  const parts = t.talk.consent.split(/(\[\[[^\]]+\]\]|\{\{[^}]+\}\})/);
  return (
    <span>
      {parts.map((p, i) =>
        p.startsWith("[[") ? (
          <a key={i} href={legalPath(locale.code)} target="_blank" rel="noopener">
            {p.slice(2, -2)}
          </a>
        ) : p.startsWith("{{") ? (
          <a key={i} href={privacyPath(locale.code)} target="_blank" rel="noopener">
            {p.slice(2, -2)}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </span>
  );
}
