/**
 * Calls to action inside a blog article (db/pms/070): halfway the text a short question from
 * the adviser that fits the article, at the end the form (with that question and a first line
 * already filled in) and three homes from the place the article is about. The form sends a
 * normal lead (form "blog", with the article as page), like the contact form.
 */
import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { useState, type FormEvent } from "react";
import { PropertyCard } from "@/components/home/results";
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

export const ASK_ID = "vraag";

/** The adviser's question for this article, or the general one for its country. */
export function useAskText(cta: ArticleCta | null | undefined) {
  const { t } = useI18n();
  const country = cta?.country ?? "both";
  return {
    question: cta?.question || t.ask.question[country],
    prefill: cta?.prefill || t.ask.prefill[country],
    country,
  };
}

/** Halfway the article: the question and a button to the form below. */
export function AskInline({ cta }: { cta: ArticleCta | null | undefined }) {
  const { t } = useI18n();
  const { question } = useAskText(cta);
  return (
    <aside className="ask-inline-box" aria-label={t.ask.button}>
      <p>{question}</p>
      <a className="btn btn-gold" href={`#${ASK_ID}`}>
        {t.ask.button} <Icon name="arrow" />
      </a>
    </aside>
  );
}

/** At the end of the article: the form, then matching homes. */
export function AskSection({
  cta,
  articleTitle,
}: {
  cta: ArticleCta | null | undefined;
  articleTitle: string;
}) {
  const { t, locale } = useI18n();
  const { question, prefill, country } = useAskText(cta);
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const homes = cta?.homes ?? [];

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
    const first = String(data.get("first") ?? "").trim();
    const last = String(data.get("last") ?? "").trim();
    const lead = {
      name: [first, last].filter(Boolean).join(" "),
      firstName: first,
      lastName: last,
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      interest: country,
      message: `${String(data.get("msg") ?? "").trim()}\n\n(Artikel: ${articleTitle})`,
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      void sendLead({ data: { ...lead, form: "blog", ...leadContext() } }).catch(() => {});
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
        data: { ...lead, ...proof, form: "blog", ...leadContext(), ...behaviourFields() },
      });
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor((result as { visitor?: string }).visitor);
      trackLeadSubmission(withStoredPhone(lead, result));
      trackGenerateLead({ form: "blog", language: locale.code, track: result.track });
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
    <>
      <section className="talk ask-section" id={ASK_ID} aria-labelledby="ask-title">
        <div className="wrap talk-grid">
          <div>
            <h2 id="ask-title">{question}</h2>
            <p className="talk-lead">{t.ask.lead}</p>
          </div>
          {done ? (
            <div className="form-done" role="status">
              <p className="form-done-text">{t.talk.thanks}</p>
            </div>
          ) : null}
          <form
            className="talk-form"
            noValidate
            onSubmit={onSubmit}
            aria-busy={sending}
            hidden={done}
          >
            <label className="hp-field" aria-hidden="true">
              Website
              <input name="website" type="text" tabIndex={-1} autoComplete="off" />
            </label>
            <div className="f-pair">
              <label className="f">
                <span>{t.detail.firstName}*</span>
                <input name="first" required autoComplete="given-name" />
              </label>
              <label className="f">
                <span>{t.detail.lastName}*</span>
                <input name="last" required autoComplete="family-name" />
              </label>
            </div>
            <div className="f-pair">
              <label className="f">
                <span>{t.talk.email}*</span>
                <input name="email" type="email" required autoComplete="email" />
              </label>
              <label className="f">
                <span>{t.talk.phone}*</span>
                <input
                  name="phone"
                  type="tel"
                  required
                  pattern="[^0-9]*([0-9][^0-9]*){8,}"
                  autoComplete="tel"
                />
              </label>
            </div>
            <label className="f">
              <span>{t.ask.yourQuestion}</span>
              <textarea name="msg" defaultValue={prefill} />
            </label>
            <label className="consent">
              <input type="checkbox" required /> <ConsentText />
            </label>
            {guard.widget}
            <div className="form-foot">
              <p className="form-status" role="status">
                {status}
              </p>
              <button className="btn btn-gold" type="submit" disabled={sending}>
                {sending ? t.talk.sending : t.talk.send} <Icon name="arrow" />
              </button>
            </div>
          </form>
        </div>
      </section>
      {homes.length > 0 && (
        <section className="journal wrap" aria-labelledby="ask-homes">
          <div className="results-bar">
            <h2 id="ask-homes">{t.ask.homes}</h2>
            <a className="journal-all" href={listingsPath(locale.code)}>
              {t.ask.allHomes} <Icon name="arrow" />
            </a>
          </div>
          <div className="listing-grid">
            {homes.map((l, i) => (
              <PropertyCard key={l.id} l={l} filters={null} index={i} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/**
 * The article HTML in two halves, split after a paragraph near the middle: only between two
 * top-level blocks (never inside a list, quote, table or box), so the HTML stays whole.
 */
export function splitArticle(html: string, share = 0.45): [string, string] {
  const cuts: number[] = [];
  let depth = 0;
  const re = /<(\/?)(ul|ol|blockquote|table|div|figure|section|aside|details)\b[^>]*>|<\/p>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m[2]) depth += m[1] ? -1 : 1;
    else if (depth === 0 && /^\s*<(p|h2|h3)\b/i.test(html.slice(m.index + m[0].length)))
      cuts.push(m.index + m[0].length);
  }
  if (cuts.length < 3) return [html, ""];
  const at = cuts[Math.floor(cuts.length * share)]!;
  return [html.slice(0, at), html.slice(at)];
}
