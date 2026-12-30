/**
 * An optional second box on the campaign forms, for a visitor who came through a Facebook or
 * Instagram ad and did not accept marketing cookies: may we tell Meta that this request came
 * from its ad? Never ticked in advance and never required. Ticked: the server sends one Lead
 * with hashed details (src/lib/meta/capi.server.ts); no pixel or cookie is loaded. Not ticked:
 * nothing goes to Meta, and the lead gets a tag that says so (lead.functions.ts).
 */
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { onConsent } from "@/lib/consent";
import { shouldAskMeta } from "@/lib/lead-context";

const TEXT = {
  nl: "Laat Facebook en Instagram weten dat mijn aanvraag via hun advertentie kwam. Mijn gegevens worden daarvoor eerst onleesbaar gemaakt (gehasht). Dit is optioneel.",
  en: "Let Facebook and Instagram know that my request came through their ad. My details are first made unreadable (hashed). This is optional.",
} as const;

export const META_OK = "meta-ok";

export function MetaConsent() {
  const { locale } = useI18n();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const check = () => setAsk(shouldAskMeta());
    check();
    const off = onConsent(check);
    return () => {
      off();
    };
  }, []);
  // The campaign pages exist in Dutch and English.
  if (!ask) return null;
  return (
    <label className="dl-check">
      <input name={META_OK} type="checkbox" />{" "}
      <span>{locale.code.startsWith("nl") ? TEXT.nl : TEXT.en}</span>
    </label>
  );
}
