import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { thumbPhoto } from "@/lib/photo";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { propertyPath, useI18n } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import {
  favoriteActions,
  favoritesPanel,
  useFavorites,
  useFavoritesPanel,
  type Favorite,
} from "@/lib/favorites";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { askCountryCode } from "@/lib/phone-ask";
import { getPropertyHrefs } from "@/lib/listings.functions";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { trackGenerateLead } from "@/lib/trackers";

/**
 * Fixed addresses of the saved homes in the page's language (db/pms/089), asked when the panel
 * opens. Until they are known, the reference alone (one 301 to the same page).
 */
function useFavoriteHrefs(list: Favorite[]) {
  const { locale } = useI18n();
  const fetchHrefs = useServerFn(getPropertyHrefs);
  const [hrefs, setHrefs] = useState<Record<string, string>>({});
  const refs = list
    .filter((f) => f.pid)
    .map((f) => f.id)
    .slice(0, 100);
  const key = `${locale.code}:${refs.join(",")}`;
  useEffect(() => {
    if (!refs.length) return;
    let live = true;
    fetchHrefs({ data: { references: refs, code: locale.code } })
      .then((x) => live && setHrefs(x))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (f: Favorite) => (f.pid ? (hrefs[f.id] ?? propertyPath(locale.code, f.id)) : undefined);
}

function FavoriteRow({ f, href }: { f: Favorite; href: string | undefined }) {
  const { t, formatPrice } = useI18n();
  return (
    <li className="fav-row">
      <a className="fav-row-img" href={href} tabIndex={-1} aria-hidden="true">
        {f.img ? <img {...thumbPhoto(f.img)} alt="" loading="lazy" decoding="async" /> : null}
      </a>
      <div className="fav-row-body">
        <a className="fav-row-title" href={href}>
          {f.title}
        </a>
        <span className="fav-row-place">{[f.town, f.region].filter(Boolean).join(" · ")}</span>
        <span className="fav-row-facts num">
          {[
            f.price ? formatPrice(f.price) : null,
            f.beds ? `${f.beds} ${t.detail.bedrooms.toLowerCase()}` : null,
            f.m2 ? `${f.m2} m²` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <button
        type="button"
        className="fav-row-remove"
        aria-label={t.favorites.remove(f.title)}
        onClick={() => favoriteActions.remove(f.id)}
      >
        <Icon name="x" />
      </button>
    </li>
  );
}

function SendForm({
  list,
  hrefFor,
}: {
  list: Favorite[];
  hrefFor: (f: Favorite) => string | undefined;
}) {
  const { t, locale, formatPrice } = useI18n();
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const first = String(data.get("first") ?? "").trim();
    const last = String(data.get("last") ?? "").trim();
    const consent = data.get("consent") === "on";
    if (!first) return setStatus(t.talk.errFirstName);
    if (!last) return setStatus(t.talk.errLastName);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setStatus(t.talk.errEmail);
    if ((String(data.get("phone") ?? "").match(/[0-9]/g) ?? []).length < 8)
      return setStatus(t.talk.errPhone);
    if (!consent) return setStatus(t.talk.errConsent);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const lines = list.map(
      (f) =>
        `• ${f.title} (ref. ${f.id})${f.price ? ` – ${formatPrice(f.price)}` : ""}${
          f.pid ? `\n  ${origin}${hrefFor(f)}` : ""
        }`,
    );
    const lead = {
      name: `${first} ${last}`,
      firstName: first,
      lastName: last,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      email,
      phone: String(data.get("phone") ?? "").trim(),
      interest:
        list.some((f) => !f.pid) && list.some((f) => f.pid)
          ? ("both" as const)
          : list.some((f) => !f.pid)
            ? ("ae" as const)
            : ("es" as const),
      message: `${t.favorites.leadIntro(list.length)}\n\n${lines.join("\n")}`,
      // For the e-mail with the list (src/lib/mail.server.ts).
      items: list.slice(0, 30).map((f) => ({
        title: f.title,
        url: f.pid ? `${origin}${hrefFor(f)}` : "",
        image: f.img && /^https?:\/\//.test(f.img) ? f.img : f.img ? `${origin}${f.img}` : "",
        price: f.price ? formatPrice(f.price) : "",
        place: [f.town, f.region].filter(Boolean).join(" · "),
        facts: [
          f.beds ? `${f.beds} ${t.detail.bedrooms.toLowerCase()}` : "",
          f.m2 ? `${f.m2} m²` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      })),
      language: locale.code,
      website: String(data.get("website") ?? ""),
    };
    if (lead.website) {
      // Counted on the server (PMS → Aanvragen & beveiliging); never reaches the CRM.
      void sendLead({ data: { ...lead, form: "favorites", ...leadContext() } }).catch(() => {});
      return setDone(true);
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
        data: { ...lead, ...proof, form: "favorites", ...leadContext(), ...behaviourFields() },
      });
      guard.reset();
      if (result.ok) rememberVisitor((result as { visitor?: string }).visitor);
      if (!result.ok) {
        setStatus(t.talk.errSend);
        return;
      }
      trackLeadSubmission(withStoredPhone(lead, result), "favorites");
      trackGenerateLead({ form: "favorites", language: locale.code, track: result.track });
      setStatus("");
      setDone(true);
    } catch {
      setStatus(t.talk.errSend);
    } finally {
      setSending(false);
    }
  };

  if (done)
    return (
      <p className="fav-sent" role="status">
        {t.favorites.sent}
      </p>
    );
  return (
    <form className="fav-send" noValidate onSubmit={onSubmit} aria-busy={sending}>
      <p className="fav-heading">{t.favorites.sendTitle}</p>
      <p>{t.favorites.sendText}</p>
      <label className="hp-field" aria-hidden="true">
        Website
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="fav-row-pair">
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
      <label className="fav-consent">
        <input name="consent" type="checkbox" required /> <ConsentText />
      </label>
      {/* Only shown when Cloudflare asks for a click: right above the send button. */}
      {guard.widget}
      <p className="fav-status" role="status">
        {status}
      </p>
      <button className="btn btn-gold" type="submit" disabled={sending}>
        {sending ? t.talk.sending : t.favorites.send} <Icon name="arrow" />
      </button>
    </form>
  );
}

/** "My favourites": slides in from the right, from the heart in the header. */
export function FavoritesPanel() {
  const { t } = useI18n();
  const open = useFavoritesPanel();
  const list = useFavorites();
  const hrefFor = useFavoriteHrefs(open ? list : []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && favoritesPanel.close();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <div
        className={`fav-backdrop${open ? " open" : ""}`}
        onClick={() => favoritesPanel.close()}
        aria-hidden="true"
      />
      <aside
        className={`fav-panel${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={t.favorites.title}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="fav-head">
          <p className="fav-title">
            {t.favorites.title} <span className="num">({list.length})</span>
          </p>
          <button
            type="button"
            className="fav-close"
            aria-label={t.detail.close}
            onClick={() => favoritesPanel.close()}
          >
            <Icon name="x" />
          </button>
        </div>
        {list.length === 0 ? (
          <div className="fav-empty">
            <Icon name="heart" />
            <p className="fav-heading">{t.favorites.empty}</p>
            <p>{t.favorites.emptyText}</p>
          </div>
        ) : (
          <>
            <ul className="fav-list">
              {list.map((f) => (
                <FavoriteRow key={f.id} f={f} href={hrefFor(f)} />
              ))}
            </ul>
            <SendForm list={list} hrefFor={hrefFor} />
          </>
        )}
      </aside>
    </>
  );
}
