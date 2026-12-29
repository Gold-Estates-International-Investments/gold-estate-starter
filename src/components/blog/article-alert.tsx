/**
 * Lead blocks in a blog article (db/pms/079): a property alert for the places the article is
 * about (first name, last name, e-mail, phone and the consent box, like every lead form; the
 * places become the preferences of the weekly property mail), and a call to action that fits
 * the kind of article.
 */
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { ConsentText } from "@/components/consent-text";
import { Icon } from "@/components/icons";
import { listingsPath, useI18n } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { trackGenerateLead } from "@/lib/trackers";
import type { ArticleCta } from "@/lib/blog-cta.server";
import { ASK_ID } from "./article-ask";

export const ALERT_ID = "woningalert";

/** "Altea, Benidorm en Calpe" (at most three names). */
function names(list: string[], and: string) {
  const l = list.slice(0, 3);
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} ${and} ${l.at(-1)}` : (l[0] ?? "");
}
const AND: Record<string, string> = { nl: "en", en: "and", fr: "et", es: "y", de: "und", pl: "i" };

/** The property alert: "Get new homes in {places}", name, e-mail, phone and consent. */
export function AlertBox({ cta, end }: { cta: ArticleCta | null | undefined; end?: boolean }) {
  const { t, locale } = useI18n();
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const places = cta?.places.length ? cta.places : (cta?.regions ?? []);
  const and = AND[locale.code.slice(0, 2)] ?? "and";
  const title = places.length ? t.alert.title(names(places, and)) : t.alert.cta.levensstijl;
  const country = cta?.country ?? "both";

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const first = String(data.get("first") ?? "").trim();
    const last = String(data.get("last") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const fail = (msg: string, name: string) => {
      setStatus(msg);
      form.querySelector<HTMLInputElement>(`input[name=${name}]`)?.focus();
    };
    if (!first) return fail(t.talk.errFirstName, "first");
    if (!last) return fail(t.talk.errLastName, "last");
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail(t.talk.errEmail, "email");
    if ((phone.match(/[0-9]/g) ?? []).length < 8) return fail(t.talk.errPhone, "phone");
    if (!form.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked) {
      setStatus(t.talk.errConsent);
      return;
    }
    const lead = {
      name: `${first} ${last}`,
      firstName: first,
      lastName: last,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      email,
      phone,
      interest: country,
      message: `Woningalert: ${places.join(", ") || "algemeen"}`,
      language: locale.code,
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      setDone(true);
      return;
    }
    setSending(true);
    setStatus(t.talk.sending);
    const ask = await askCountryCode(lead.phone, locale.code);
    if (ask) {
      setSending(false);
      setStatus(ask);
      form.querySelector<HTMLInputElement>("input[type=tel]")?.focus();
      return;
    }
    try {
      const proof = await guard.proof();
      const result = (await sendLead({
        data: {
          ...lead,
          ...proof,
          form: "woningalert",
          ...leadContext(),
          ...behaviourFields(),
          alert: { country, places: cta?.places ?? [], regions: cta?.regions ?? [] },
        },
      })) as { ok: boolean; error?: string; visitor?: string; track?: boolean };
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor(result.visitor);
      trackLeadSubmission(withStoredPhone(lead, result));
      trackGenerateLead({ form: "woningalert", language: locale.code, track: result.track });
      setStatus("");
      setDone(true);
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      className={`alert-box${end ? " alert-box-end" : ""}`}
      id={end ? ALERT_ID : undefined}
      aria-label={title}
    >
      <p className="alert-title">{title}</p>
      <p className="alert-text">{t.alert.text}</p>
      {done ? (
        <p className="alert-done" role="status">
          {t.alert.done}
        </p>
      ) : (
        <form className="alert-form" noValidate onSubmit={onSubmit} aria-busy={sending}>
          <label className="hp-field" aria-hidden="true">
            Website
            <input name="website" type="text" tabIndex={-1} autoComplete="off" />
          </label>
          <div className="alert-row">
            <input
              name="first"
              required
              autoComplete="given-name"
              placeholder={`${t.detail.firstName}*`}
              aria-label={t.detail.firstName}
            />
            <input
              name="last"
              required
              autoComplete="family-name"
              placeholder={`${t.detail.lastName}*`}
              aria-label={t.detail.lastName}
            />
          </div>
          <div className="alert-row">
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder={`${t.alert.email}*`}
              aria-label={t.alert.email}
            />
            <input
              name="phone"
              type="tel"
              required
              pattern="[^0-9]*([0-9][^0-9]*){8,}"
              autoComplete="tel"
              placeholder={`${t.talk.phone}*`}
              aria-label={t.talk.phone}
            />
          </div>
          <div className="alert-row">
            <button className="btn btn-gold" type="submit" disabled={sending}>
              {sending ? t.talk.sending : t.alert.button} <Icon name="arrow" />
            </button>
          </div>
          <label className="dl-check">
            <input type="checkbox" required /> <ConsentText />
          </label>
          {guard.widget}
          <p className="form-status" role="status">
            {status}
          </p>
        </form>
      )}
    </aside>
  );
}

/** The call to action that fits the article: a place, buying, investing or living. */
export function KindCta({ cta }: { cta: ArticleCta | null | undefined }) {
  const { t, locale } = useI18n();
  if (!cta) return null;
  const place = cta.places[0] ?? cta.regions[0] ?? cta.place;
  if (cta.kind === "regio" && place)
    return (
      <div className="kind-cta wrap">
        <a
          className="btn btn-gold"
          href={`${listingsPath(locale.code)}?q=${encodeURIComponent(place)}`}
        >
          {t.alert.cta.regio(place)} <Icon name="arrow" />
        </a>
      </div>
    );
  if (cta.kind === "kopen" && cta.guides.length)
    return (
      <div className="kind-cta wrap">
        <p className="label">{t.alert.cta.kopen}</p>
        <ul>
          {cta.guides.map((g) => (
            <li key={g.href}>
              <a href={g.href}>
                {g.title} <Icon name="arrow" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    );
  if (cta.kind === "investeren")
    return (
      <div className="kind-cta wrap">
        <a className="btn btn-gold" href={`#${ASK_ID}`}>
          {t.alert.cta.investeren(t.alert.countries[cta.country])} <Icon name="arrow" />
        </a>
      </div>
    );
  return (
    <div className="kind-cta wrap">
      <a className="btn btn-gold" href={`#${ALERT_ID}`}>
        {t.alert.cta.levensstijl} <Icon name="arrow" />
      </a>
    </div>
  );
}
