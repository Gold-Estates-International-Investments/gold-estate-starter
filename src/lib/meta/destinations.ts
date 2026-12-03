/**
 * Where a PMS ad sends people (docs/meta-ads.md §1): the property page on our site, a Meta lead
 * form, or a WhatsApp chat with the XMS Messenger bot (no form). The campaign is the same for all
 * three (OUTCOME_LEADS, HOUSING BE+NL, max. € 50/day, always PAUSED; rules.ts); only the ad
 * set's destination and the ad's button differ. Pure, no imports: tested in destinations.test.ts.
 *
 * WhatsApp: built from Meta's click-to-WhatsApp documentation, not yet tested live (no token).
 * The first live draft must be checked in Ads Manager before anyone switches it on.
 */
export const DESTINATIONS = ["website", "form", "whatsapp"] as const;
export type Destination = (typeof DESTINATIONS)[number];

export const DESTINATION_LABELS: Record<Destination, string> = {
  website: "naar de website",
  form: "Meta-formulier",
  whatsapp: "WhatsApp-gesprek",
};

export interface DestinationInput {
  destination: Destination;
  pageId: string;
  datasetId: string;
  link: string;
  leadFormId?: string | null | undefined;
  /** The first message the visitor sees typed in WhatsApp (they still press send). */
  whatsappText?: string | null | undefined;
}

/** "Hallo! Ik heb interesse in GE_APP_… (Estepona). Kunt u mij meer vertellen?" */
export function whatsappGreeting(reference: string, town?: string | null): string {
  const where = town?.trim() ? ` (${town.trim()})` : "";
  return `Hallo! Ik heb interesse in woning ${reference}${where}. Kunt u mij meer vertellen?`;
}

/** The property reference in a greeting, so the bot (and the PMS) know which home it is about. */
export function referenceFromGreeting(text: string | null | undefined): string | null {
  const m = (text ?? "").match(/\bwoning\s+([A-Z0-9][A-Z0-9_.\- ]{2,40}?)(?=\s*\(|\.\s|\.?$)/i);
  return m ? m[1]!.trim() : null;
}

/** The ad set fields and the ad's button for a destination. Throws on missing input. */
export function destinationSpec(i: DestinationInput) {
  switch (i.destination) {
    case "website":
      return {
        adset: {
          destination_type: "WEBSITE",
          optimization_goal: "OFFSITE_CONVERSIONS",
          promoted_object: { pixel_id: i.datasetId, custom_event_type: "LEAD" },
        },
        callToAction: { type: "LEARN_MORE", value: { link: i.link } },
        extraCreative: {},
      };
    case "form":
      if (!/^\d{6,25}$/.test(i.leadFormId ?? ""))
        throw new Error("Kies een Meta-leadformulier (ID) voor een advertentie met formulier.");
      return {
        adset: {
          destination_type: "ON_AD",
          optimization_goal: "LEAD_GENERATION",
          promoted_object: { page_id: i.pageId },
        },
        callToAction: { type: "SIGN_UP", value: { lead_gen_form_id: i.leadFormId } },
        extraCreative: {},
      };
    case "whatsapp": {
      const text = (i.whatsappText ?? "").trim();
      if (text.length < 5 || text.length > 300)
        throw new Error("Openingszin voor WhatsApp: 5 tot 300 tekens.");
      return {
        adset: {
          destination_type: "WHATSAPP",
          // Leads objective with WhatsApp as destination: Meta optimises for conversations.
          optimization_goal: "CONVERSATIONS",
          promoted_object: { page_id: i.pageId },
        },
        callToAction: {
          type: "WHATSAPP_MESSAGE",
          value: { app_destination: "WHATSAPP", link: "https://api.whatsapp.com/send" },
        },
        // The message already typed in the visitor's WhatsApp ("autofill"), with the home's
        // reference, so the bot knows which home the chat is about.
        extraCreative: {
          page_welcome_message: {
            type: "VISUAL_EDITOR",
            version: 2,
            landing_screen_type: "welcome_message",
            media_type: "text",
            text_format: {
              customer_action_type: "autofill_message",
              message: { autofill_message: { content: text }, text },
            },
          },
        },
      };
    }
  }
}
