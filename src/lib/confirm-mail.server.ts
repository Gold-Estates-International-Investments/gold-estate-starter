/**
 * The confirmation mail after a form, in the visitor's language, from our own address
 * (Resend, src/lib/mail.server.ts), logged in PMS → E-mail.
 *
 * - contact:   "we received your message" (Spain / Dubai when known)
 * - viewing:   "your viewing request for <home>", with the home
 * - favorites: the saved homes (the promised favourites list)
 * Buttons for the next step: book a call (MAIL_BOOKING_URL), complete the search profile,
 * WhatsApp (MAIL_WHATSAPP, international format; without it: "ask your question by email"),
 * and a way back to the home, the favourites or matching homes. Links carry the visitor id,
 * so the browser on any device gets the favourites and search profile back (no login).
 */
import { dictionaries, listingsPath, localeHome, type Locale } from "@/i18n";
import { renderConfirmMail, sendMail, type MailItem } from "./mail.server";
import { logMail, prefsUrl } from "./weekly-mail.server";

import { siteUrl as SITE } from "./site-url.server";

const withVisitor = (url: string, visitor: string | undefined, extra = "") => {
  if (!visitor) return url;
  const u = new URL(url, SITE());
  u.searchParams.set("gv", visitor);
  if (extra) u.searchParams.set(extra, "1");
  return u.toString();
};

export async function sendConfirmation(input: {
  form: string;
  email: string;
  firstName: string;
  locale: string;
  interest?: string | undefined;
  page?: string | undefined;
  property?: { title: string; ref: string } | undefined;
  items?: MailItem[] | undefined;
  ids?: { token: string; visitorId: string } | null;
  /** Guide download (db/pms/071): the guide and its temporary download link. */
  guide?: { title: string; url: string } | undefined;
}) {
  const kind = input.guide
    ? "guide"
    : input.form === "viewing" || input.form === "favorites"
      ? input.form
      : "contact";
  if (kind === "favorites" && !input.items?.length) return;
  const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
  const m = dictionaries[code].mail;
  const v = input.ids?.visitorId;
  const title = input.property?.title ?? "";

  const subject =
    kind === "guide"
      ? m.guideSubject.replace("{title}", input.guide!.title)
      : kind === "viewing"
        ? m.viewingSubject.replace("{title}", title || "Gold Estates")
        : kind === "favorites"
          ? m.subject
          : m.contactSubject;
  const text =
    kind === "guide"
      ? m.guideText
      : kind === "viewing"
        ? m.viewingText.replace("{title}", title || "Gold Estates")
        : kind === "favorites"
          ? m.intro
          : input.interest === "es"
            ? m.contactTextEs
            : input.interest === "ae"
              ? m.contactTextAe
              : m.contactText;

  const buttons: Array<{ url: string; text: string; hint?: string }> = [];
  if (kind === "guide") buttons.push({ url: input.guide!.url, text: m.ctaGuide });
  const booking = process.env["MAIL_BOOKING_URL"];
  if (booking) buttons.push({ url: booking, text: m.ctaBook });
  if (kind === "favorites")
    buttons.push({
      url: withVisitor(localeHome(code), v, "fav"),
      text: m.ctaFavorites,
      hint: m.ctaFavoritesText,
    });
  if (input.ids)
    buttons.push({ url: prefsUrl(input.ids.token), text: m.ctaProfile, hint: m.ctaProfileText });
  // WhatsApp later (MAIL_WHATSAPP); until then the visitor answers by mail.
  const wa = (process.env["MAIL_WHATSAPP"] ?? "").replace(/[^\d]/g, "");
  const about = title ? `${title} (${input.property?.ref})` : "Gold Estates";
  if (wa)
    buttons.push({
      url: `https://wa.me/${wa}?text=${encodeURIComponent(about)}`,
      text: m.ctaWhatsapp,
    });
  else {
    const to = process.env["MAIL_REPLY_TO"] || "info@gold-estates.com";
    buttons.push({
      url: `mailto:${to}?subject=${encodeURIComponent(`Re: ${subject}`)}`,
      text: m.ctaReply,
    });
  }
  if (kind === "viewing" && input.page?.startsWith("http"))
    buttons.push({ url: withVisitor(input.page, v), text: m.ctaHome });
  if (kind === "contact")
    buttons.push({ url: withVisitor(`${SITE()}${listingsPath(code)}`, v), text: m.ctaMatches });

  const mail = renderConfirmMail({
    locale: code,
    firstName: input.firstName,
    subject,
    text,
    ...(kind === "favorites" && input.items
      ? { items: input.items.map((i) => ({ ...i, url: i.url ? withVisitor(i.url, v) : "" })) }
      : {}),
    nextTitle: m.nextTitle,
    buttons,
  });
  const trackKey = crypto.randomUUID();
  const r = await sendMail({ to: input.email, ...mail, track: { key: trackKey, site: SITE() } });
  if (!r.sent) console.error(`${kind} confirmation not sent:`, r.error);
  await logMail({
    trackKey,
    kind: kind === "favorites" ? "favorites" : `confirm-${kind}`,
    to: input.email,
    subject: mail.subject,
    resendId: r.id,
    error: r.error,
  });
}
