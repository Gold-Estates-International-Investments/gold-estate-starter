/**
 * The phone number shown on the website. Both numbers lead to a voicemail in Flemish and
 * Dutch. Visitors in the Netherlands (time zone Europe/Amsterdam) see the Dutch number;
 * everyone else (Belgium included) sees the Belgian one.
 *
 * The server always renders the Belgian number; Dutch visitors get the Dutch one right after
 * the page loads (the time zone is only known in the browser).
 */
import { useEffect, useState } from "react";

export interface Phone {
  country: "be" | "nl";
  display: string;
  href: string;
}

export const PHONES = {
  be: { country: "be", display: "+32 460 25 68 49", href: "tel:+32460256849" },
  nl: { country: "nl", display: "+31 970 102 87 895", href: "tel:+3197010287895" },
} as const satisfies Record<string, Phone>;

export function phoneForVisitor(): Phone {
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Amsterdam") return PHONES.nl;
  } catch {
    // Old browser: Belgian number.
  }
  return PHONES.be;
}

/** The number for this visitor (Belgian during server rendering). */
export function usePhone(): Phone {
  const [phone, setPhone] = useState<Phone>(PHONES.be);
  useEffect(() => setPhone(phoneForVisitor()), []);
  return phone;
}
