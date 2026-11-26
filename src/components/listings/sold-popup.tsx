import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { localeHome, useI18n } from "@/i18n";
import { searchActions } from "@/lib/search-store";

/**
 * Pop-up on a sold (or no longer available) home, for visitors who arrive from Google, an AI
 * assistant or an old link: the sale is shown as proof that this market moves fast, with two
 * clear next steps: see what is still for sale nearby, or be told first about new homes.
 * Once per home per visit; Escape, the cross or a click outside closes it.
 */
export function SoldPopup({
  reference,
  title,
  place,
  sold,
  dubai,
  similarHref,
}: {
  reference: string;
  title: string;
  place: string;
  sold: boolean;
  dubai: boolean;
  similarHref: string;
}) {
  const { t, locale } = useI18n();
  const g = t.gone;
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const key = `ge.soldpopup.${reference}`;

  useEffect(() => {
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      // Storage blocked: show it anyway.
    }
    const id = window.setTimeout(() => setOpen(true), 700);
    return () => window.clearTimeout(id);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked.
    }
    // Focus on the dialog itself (screen readers, Escape), not on a button.
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, key]);

  if (!open) return null;
  const fill = (s: string) =>
    s.replace("{place}", place || (dubai ? "Dubai" : "…")).replace("{title}", title);

  return (
    <div className="sold-pop-backdrop" onClick={() => setOpen(false)}>
      <div
        ref={dialog}
        tabIndex={-1}
        className="sold-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sold-pop-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="sold-pop-close"
          aria-label={g.popupClose}
          onClick={() => setOpen(false)}
        >
          ×
        </button>
        <p className="sold-pop-kicker">
          <span className="sold-pop-dot" aria-hidden="true" />
          {sold ? g.popupKickerSold : g.popupKickerGone}
        </p>
        <h2 id="sold-pop-title">{dubai ? g.popupTitleAe : g.popupTitleEs}</h2>
        <p className="sold-pop-text">{fill(dubai ? g.popupTextAe : g.popupTextEs)}</p>
        <div className="sold-pop-actions">
          <a className="btn btn-gold" href={similarHref} onClick={() => setOpen(false)}>
            {fill(g.popupPrimary)} <Icon name="arrow" />
          </a>
          <Link
            className="btn btn-ink"
            to={localeHome(locale.code) as never}
            hash="talk"
            onClick={() => searchActions.setMessage(fill(g.popupMessage))}
          >
            {g.popupSecondary}
          </Link>
        </div>
      </div>
    </div>
  );
}
