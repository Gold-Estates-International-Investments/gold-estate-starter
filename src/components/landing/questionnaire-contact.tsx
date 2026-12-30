/** Last step of the questionnaire: the visitor's e-mail and phone, and sending the lead. */
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { ConsentText } from "@/components/consent-text";
import { Icon } from "@/components/icons";
import { rememberAdviser } from "@/components/listings/cta-cards";
import { META_OK, MetaConsent } from "@/components/meta-consent";
import { team } from "@/data/gold-estates";
import {
  Q_TYPES,
  Q_WISHES,
  type QType,
  type QWish,
  type Questionnaire,
} from "@/data/questionnaires";
import { useI18n } from "@/i18n";
import { REGIONS } from "@/lib/areas";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { newMetaLeadEventId, trackGenerateLead, trackMetaLead } from "@/lib/trackers";

export interface Answers {
  type?: QType | "unknown";
  purpose?: string;
  towns: string[];
  wishes: QWish[];
  beds?: number | 0;
  budget?: string;
  when?: string;
  finance?: string;
}

export interface Who {
  first: string;
  last: string;
}

/** The advisors: the lead is assigned in GOAT, and that advisor follows up in their own name. */
const ADVISORS = team.filter((m) => m.id !== "brunoDt" && m.id !== "brunoVdd");

export function Advisor() {
  return (
    <div className="qn-advisor">
      <span className="qn-faces" aria-hidden="true">
        {ADVISORS.map((m) => (
          <img key={m.id} src={m.photo} alt="" width={44} height={44} loading="lazy" />
        ))}
      </span>
      <span>
        <strong>Eén vaste adviseur voor jou</strong>
        Nederlandstalig, van de eerste vraag tot na de sleutels
      </span>
    </div>
  );
}

export function ContactStep({
  q,
  a,
  who,
  count,
  onDone,
}: {
  q: Questionnaire;
  a: Answers;
  who: Who;
  count: number | null;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState("");
  const [fieldErr, setFieldErr] = useState<{ field: "email" | "phone"; msg: string } | null>(null);
  const [sending, setSending] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();

  const summary = () => {
    const town = a.towns.length
      ? q.towns
          .filter((x) => a.towns.includes(x.id))
          .map((x) => x.label)
          .join(", ")
      : `Heel de ${q.regionName}`;
    const budget = q.budgets.find((b) => b.id === a.budget)?.label;
    const beds = a.beds ? `${a.beds} of meer` : "Maakt niet uit";
    return [
      `Vragenlijst ${q.regionName}`,
      `Woning: ${a.type && a.type !== "unknown" ? Q_TYPES[a.type].label : "Weet ik nog niet"}`,
      a.purpose && `Doel: ${a.purpose}`,
      `Gebied: ${town}`,
      a.wishes.length && `Moet erbij: ${a.wishes.map((w) => Q_WISHES[w].label).join(", ")}`,
      `Slaapkamers: ${beds}`,
      budget && `Budget: ${budget}`,
      a.when && `Termijn: ${a.when}`,
      a.finance && `Betaling: ${a.finance}`,
      count != null && `Passende woningen op de site: ${count}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const value = (n: string) =>
      (form.querySelector<HTMLInputElement>(`input[name=${n}]`)?.value ?? "").trim();
    // The browser's type=email check accepts "name@domain" without an extension, but the
    // server (and every CRM after it) rejects that, so check for a dot after the @.
    const bad: { field: "email" | "phone"; msg: string } | null =
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value("email"))
        ? { field: "email", msg: t.talk.errEmail }
        : (value("phone").match(/[0-9]/g) ?? []).length < 8
          ? { field: "phone", msg: t.talk.errPhone }
          : null;
    setFieldErr(bad);
    if (bad) {
      setStatus("");
      form.querySelector<HTMLInputElement>(`input[name=${bad.field}]`)?.focus();
      return;
    }
    if (!form.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked) {
      setStatus(t.talk.errConsent);
      return;
    }
    const data = new FormData(form);
    const { first, last } = who;
    const lead = {
      name: [first, last].filter(Boolean).join(" "),
      firstName: first,
      lastName: last,
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      interest: "es" as const,
      message: summary(),
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: String(data.get("website") ?? ""),
    };
    const places = q.towns
      .filter((x) => a.towns.includes(x.id))
      .flatMap((x) => x.names)
      .slice(0, 12);
    if (lead.website) {
      void sendLead({ data: { ...lead, form: q.formKey, ...leadContext() } }).catch(() => {});
      onDone();
      return;
    }
    setSending(true);
    setStatus(t.talk.sending);
    const ask = await askCountryCode(lead.phone, locale.code);
    if (ask) {
      setSending(false);
      setStatus("");
      setFieldErr({ field: "phone", msg: ask });
      form.querySelector<HTMLInputElement>("input[type=tel]")?.focus();
      return;
    }
    try {
      const proof = await guard.proof();
      const askedMeta = !!form.querySelector<HTMLInputElement>(`input[name=${META_OK}]`)?.checked;
      const context = leadContext(askedMeta);
      const metaEventId = newMetaLeadEventId(askedMeta);
      const result = (await sendLead({
        data: {
          ...lead,
          ...proof,
          form: q.formKey,
          ...context,
          ...(metaEventId
            ? {
                meta: {
                  ...("meta" in context && context.meta ? context.meta : {}),
                  event_id: metaEventId,
                },
              }
            : {}),
          ...behaviourFields(),
          alert: {
            country: "es",
            places,
            regions: [REGIONS.find((r) => r.key === q.regionKey)?.db ?? q.regionName],
          },
        },
      })) as {
        ok: boolean;
        visitor?: string;
        adviser?: string | null;
        metaExternalId?: string;
      };
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor(result.visitor);
      if (result.adviser) rememberAdviser(result.adviser);
      trackLeadSubmission(withStoredPhone(lead, result), q.formKey);
      trackGenerateLead({ form: q.formKey, language: locale.code });
      const stored = withStoredPhone(lead, result);
      trackMetaLead({
        form: q.formKey,
        region: q.regionName,
        eventId: metaEventId,
        user: {
          email: stored.email,
          phone: stored.phone,
          firstName: stored.firstName,
          lastName: stored.lastName,
          externalId: result.metaExternalId,
        },
      });
      setStatus("");
      onDone();
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <h2 className="qn-h" tabIndex={-1}>
        Waar mogen we jouw selectie naartoe sturen, {who.first}? <span aria-hidden="true">📩</span>
      </h2>
      <p className="qn-sub">
        Je adviseur stuurt ze persoonlijk door en belt je kort om ze samen te overlopen.
      </p>
      <form className="qn-form dl-form" noValidate onSubmit={onSubmit} aria-busy={sending}>
        <label className="hp-field" aria-hidden="true">
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
        <label>
          <span>{t.talk.email}</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            autoFocus
            aria-invalid={fieldErr?.field === "email" || undefined}
            aria-describedby={fieldErr?.field === "email" ? "qn-err-email" : undefined}
            onInput={() => fieldErr?.field === "email" && setFieldErr(null)}
          />
          {fieldErr?.field === "email" && (
            <small className="qn-field-err" id="qn-err-email">
              {fieldErr.msg} Bijvoorbeeld: naam@gmail.com
            </small>
          )}
        </label>
        <label>
          <span>Gsm</span>
          <input
            name="phone"
            type="tel"
            required
            pattern="[^0-9]*([0-9][^0-9]*){8,}"
            autoComplete="tel"
            aria-invalid={fieldErr?.field === "phone" || undefined}
            aria-describedby={fieldErr?.field === "phone" ? "qn-err-phone" : undefined}
            onInput={() => fieldErr?.field === "phone" && setFieldErr(null)}
          />
          {fieldErr?.field === "phone" && (
            <small className="qn-field-err" id="qn-err-phone">
              {fieldErr.msg}
            </small>
          )}
        </label>
        <label className="dl-check">
          <input type="checkbox" required /> <ConsentText />
        </label>
        <MetaConsent />
        {guard.widget}
        <p className="form-status" role="status">
          {status}
        </p>
        <button className="btn btn-gold qn-cta" type="submit" disabled={sending}>
          {sending ? t.talk.sending : "Ontgrendel mijn selectie"} <Icon name="lock" />
        </button>
        <p className="qn-small">Gratis en vrijblijvend. Antwoord binnen 1 werkdag.</p>
      </form>
      <Advisor />
    </>
  );
}
