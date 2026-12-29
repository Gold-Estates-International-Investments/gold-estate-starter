/**
 * Guide downloads (db/pms/071): the button, the form (only opened by a click, never by
 * itself) and the boxes in the guide. After the form the PDF download starts at once and the
 * link is also mailed (7 days). The form is a normal lead ("gids"), with when and budget when
 * given.
 */
import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { useI18n, type Locale } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { trackGenerateLead } from "@/lib/trackers";
import type { GuideSummary } from "@/lib/guides.server";

/** The PDF language for this page language, or null when there is none yet. */
export function pdfLocale(g: Pick<GuideSummary, "pdf">, code: Locale): string | null {
  const want = code === "fr-be" ? "fr" : code;
  const order = [want, ...(want === "nl-be" ? ["nl"] : want === "nl" ? ["nl-be"] : []), "en", "nl"];
  return order.find((l) => g.pdf.includes(l)) ?? null;
}

const DUBAI = /dubai|dubaï|dubái|dubaju|emirat/i;

export function DownloadButton({
  onClick,
  short,
  className = "btn btn-gold",
}: {
  onClick: () => void;
  short?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <button type="button" className={className} onClick={onClick}>
      {short ? t.library.short : t.library.download} <Icon name="arrow" />
    </button>
  );
}

/** The form in a dialog. */
export function DownloadDialog({
  guide,
  title,
  onClose,
}: {
  guide: Pick<GuideSummary, "id" | "pdf">;
  title: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="dl-dialog" onClose={onClose} aria-labelledby="dl-title">
      <div className="dl-inner">
        <button
          type="button"
          className="dl-close"
          onClick={() => ref.current?.close()}
          aria-label={t.library.close}
        >
          <Icon name="x" />
        </button>
        <p className="label">{t.guides.allLabel}</p>
        <h2 id="dl-title">{t.library.formTitle}</h2>
        <p className="dl-guide">{title}</p>
        <GuideLeadForm guide={guide} title={title} />
      </div>
    </dialog>
  );
}

/**
 * The download form itself (in the dialog, or straight on a landing page). "short": only name,
 * e-mail, phone and the consent box (landing pages); "submitLabel": the button text.
 */
export function GuideLeadForm({
  guide,
  title,
  short,
  submitLabel,
}: {
  guide: Pick<GuideSummary, "id" | "pdf">;
  title: string;
  short?: boolean;
  submitLabel?: string;
}) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const lang = pdfLocale(guide, locale.code);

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
    const when = String(data.get("when") ?? "");
    const budget = String(data.get("budget") ?? "");
    const remark = String(data.get("remark") ?? "").trim();
    const lead = {
      name: [first, last].filter(Boolean).join(" "),
      firstName: first,
      lastName: last,
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      interest: (DUBAI.test(title) ? "ae" : "both") as "ae" | "both",
      message: [
        `Download gids: ${title}`,
        when && `${t.library.when} ${when}`,
        budget && `${t.library.budget}: ${budget}`,
        remark,
      ]
        .filter(Boolean)
        .join("\n"),
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      void sendLead({ data: { ...lead, form: "gids", ...leadContext() } }).catch(() => {});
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
          form: "gids",
          ...leadContext(),
          ...behaviourFields(),
          guide: { id: guide.id, locale: lang ?? locale.code, title },
        },
      })) as { ok: boolean; error?: string; visitor?: string; download?: string | null };
      guard.reset();
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      rememberVisitor(result.visitor);
      trackLeadSubmission(withStoredPhone(lead, result));
      trackGenerateLead({ form: "gids", language: locale.code });
      setStatus("");
      setDone(true);
      if (result.download) {
        setLink(result.download);
        window.location.assign(result.download);
      }
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  return done ? (
    <div className="dl-done" role="status">
      <p>{link ? t.library.ready : t.talk.thanks}</p>
      {link && (
        <a className="btn btn-gold" href={link}>
          {t.library.again} <Icon name="arrow" />
        </a>
      )}
    </div>
  ) : (
    <form className="dl-form" noValidate onSubmit={onSubmit} aria-busy={sending}>
      <p className="dl-lead">{lang ? t.library.formLead : t.library.noPdf}</p>
      <label className="hp-field" aria-hidden="true">
        Website
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="dl-pair">
        <label>
          <span>{t.detail.firstName}*</span>
          <input name="first" required autoComplete="given-name" />
        </label>
        <label>
          <span>{t.detail.lastName}*</span>
          <input name="last" required autoComplete="family-name" />
        </label>
      </div>
      <div className="dl-pair">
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
      </div>
      {!short && (
        <div className="dl-pair">
          <label>
            <span>{t.library.when}</span>
            <select name="when" defaultValue="">
              <option value="">{t.library.choose}</option>
              {t.library.whenOpts.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.library.budget}</span>
            <select name="budget" defaultValue="">
              <option value="">{t.library.choose}</option>
              {t.library.budgetOpts.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!short && (
        <label>
          <span>{t.library.remark}</span>
          <textarea name="remark" rows={2} />
        </label>
      )}
      <label className="dl-check">
        <input type="checkbox" required /> <ConsentText />
      </label>
      {guard.widget}
      <div className="dl-foot">
        <p className="form-status" role="status">
          {status}
        </p>
        <button className="btn btn-gold" type="submit" disabled={sending}>
          {sending ? t.talk.sending : (submitLabel ?? t.library.submit)} <Icon name="arrow" />
        </button>
      </div>
    </form>
  );
}

/**
 * Inside the guide text: what the PDF adds (worked example, step plan, cost overview, your
 * situation, homes) and that it is free. "end": the thank-you version after the text.
 */
export function DownloadBox({ onClick, end }: { onClick: () => void; end?: boolean }) {
  const { t } = useI18n();
  const l = t.library;
  return (
    <aside className={`dl-more${end ? " dl-more-end" : ""}`}>
      <div>
        <h2 className="dl-more-title">{end ? l.thanksTitle : l.moreTitle}</h2>
        {end && <p className="dl-more-lead">{l.thanksText}</p>}
        <ul>
          {l.extrasList.map((x) => (
            <li key={x}>
              <Icon name="check" /> {x}
            </li>
          ))}
        </ul>
      </div>
      <div className="dl-more-act">
        <DownloadButton onClick={onClick} short={!end} />
        <p>{l.free}</p>
      </div>
    </aside>
  );
}

/** A slim bar at the bottom while reading (after the top of the guide), never over the text. */
export function DownloadBar({ onClick, watch }: { onClick: () => void; watch: string }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const top = document.getElementById(watch);
    const onScroll = () => {
      const past = top ? top.getBoundingClientRect().bottom < 0 : window.scrollY > 600;
      const nearEnd = window.scrollY > document.body.scrollHeight - window.innerHeight * 1.8;
      setShow(past && !nearEnd);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [watch]);
  return (
    <div className={`dl-bar${show ? " show" : ""}`} aria-hidden={!show}>
      <span>{t.library.extras}</span>
      <DownloadButton onClick={onClick} short />
    </div>
  );
}
