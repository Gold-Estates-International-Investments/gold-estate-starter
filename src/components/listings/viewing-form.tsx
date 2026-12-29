import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { contact } from "@/data/gold-estates";
import { usePhone } from "@/lib/phone";
import { useI18n } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { trackGenerateLead } from "@/lib/trackers";

/**
 * "Book a viewing" form beside a property. Sends a lead to the CRM like the contact form,
 * with the property title and reference in the message.
 */
export function ViewingForm({ title, reference }: { title: string; reference: string }) {
  const phone = usePhone();
  const { t, locale } = useI18n();
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const missing = [...form.querySelectorAll<HTMLInputElement>("[required]")].find((el) =>
      el.type === "checkbox" ? !el.checked : !el.value.trim() || !el.checkValidity(),
    );
    if (missing) {
      setStatus(
        missing.type === "checkbox"
          ? t.talk.errConsent
          : missing.type === "email"
            ? t.talk.errEmail
            : missing.type === "tel"
              ? t.talk.errPhone
              : missing.name === "last"
                ? t.talk.errLastName
                : t.talk.errFirstName,
      );
      missing.focus();
      return;
    }
    const data = new FormData(form);
    const text = (k: string) => String(data.get(k) ?? "").trim();
    const lead = {
      name: [text("first"), text("last")].filter(Boolean).join(" "),
      firstName: text("first"),
      lastName: text("last"),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      email: text("email"),
      phone: text("phone"),
      interest: "es" as const,
      message: `${text("msg")}\n\n${title} (ref. ${reference})`.trim(),
      language: locale.code,
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      // Counted on the server (PMS → Aanvragen & beveiliging); never reaches the CRM.
      void sendLead({ data: { ...lead, form: "viewing", ...leadContext() } }).catch(() => {});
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
      const result = await sendLead({
        data: {
          ...lead,
          ...proof,
          form: "viewing",
          ...leadContext(),
          ...behaviourFields(),
          property: { title, ref: reference },
        },
      });
      guard.reset();
      if (result.ok) rememberVisitor((result as { visitor?: string }).visitor);
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      trackLeadSubmission(withStoredPhone(lead, result), "viewing");
      trackGenerateLead({
        form: "viewing",
        language: locale.code,
        propertyRef: reference,
        track: result.track,
      });
      setStatus("");
      form.reset();
      setDone(true);
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pd-form" id="viewing">
      <h2 className="label">{t.results.book}</h2>
      {done && (
        <div className="form-done is-light" role="status">
          <p className="form-done-text">{t.talk.thanks}</p>
          <button type="button" className="btn btn-line" onClick={() => setDone(false)}>
            {t.talk.again} <Icon name="arrow" />
          </button>
        </div>
      )}
      {/* Hidden, not removed, after sending: the spam check (Turnstile) keeps working. */}
      <form noValidate onSubmit={onSubmit} aria-busy={sending} hidden={done}>
        <label className="hp-field" aria-hidden="true">
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
        <div className="pd-form-row">
          <label>
            <span>{t.detail.firstName}*</span>
            <input name="first" required autoComplete="given-name" />
          </label>
          <label>
            <span>{t.detail.lastName}*</span>
            <input name="last" required autoComplete="family-name" />
          </label>
        </div>
        <label>
          <span>{t.talk.email}*</span>
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          <span>{t.talk.phone}*</span>
          <input
            name="phone"
            type="tel"
            required
            pattern="[^0-9]*([0-9][^0-9]*){8,}"
            autoComplete="tel"
          />
        </label>
        <label>
          <span>{t.detail.message}</span>
          <textarea name="msg" rows={4} defaultValue={t.detail.viewingMessage} />
        </label>
        <label className="pd-consent">
          <input type="checkbox" required /> <ConsentText />
        </label>
        {/* Only shown when Cloudflare asks for a click: right above the send button. */}
        {guard.widget}
        <p className="pd-form-status" role="status">
          {status}
        </p>
        <button className="btn btn-ink" type="submit" disabled={sending}>
          {sending ? t.talk.sending : t.results.book} <Icon name="arrow" />
        </button>
      </form>
      <p className="pd-form-vip">
        <span>{t.contact.vipLabel}</span>
        <a className="num" href={phone.href}>
          {phone.display}
        </a>
      </p>
    </div>
  );
}
