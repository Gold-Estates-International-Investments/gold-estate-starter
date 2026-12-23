/**
 * The country's buying guide as a free PDF in every blog article (17 Dec 2026, growth plan:
 * most visitors arrive on articles, and a guide is the strongest reason to leave a name).
 * A box after the text, a slim bar while reading, and the usual guide form in a dialog: the
 * lead is a normal "gids" lead, the PDF starts at once and the link is mailed.
 */
import { useState } from "react";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import { contact } from "@/data/gold-estates";
import { DownloadBar, DownloadButton, DownloadDialog } from "@/components/guides/guide-download";

/** The GOAT bot (Bruno, 17 Dec 2026: every WhatsApp button goes to the bot, with a message). */
const BOT = contact.botWhatsapp.replace(/\D/g, "");

export function ArticleGuideOffer({
  guide,
  articleTitle,
}: {
  guide: { id: number; pdf: string[]; title: string } | null | undefined;
  articleTitle: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!guide) return null;
  const l = t.library;
  return (
    <>
      <aside className="dl-more wrap" aria-label={l.articleOffer}>
        <div>
          <p className="label">{l.articleOffer}</p>
          <h2 className="dl-more-title">{guide.title}</h2>
          <ul>
            {l.extrasList.map((x) => (
              <li key={x}>
                <Icon name="check" /> {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="dl-more-act">
          <DownloadButton onClick={() => setOpen(true)} />
          <p>{l.free}</p>
          {BOT && (
            <a
              className="dl-more-wa"
              href={`https://wa.me/${BOT}?text=${encodeURIComponent(l.articleWhatsappText(articleTitle))}`}
              target="_blank"
              rel="noopener"
            >
              {l.articleWhatsapp} <Icon name="arrow" />
            </a>
          )}
        </div>
      </aside>
      <DownloadBar onClick={() => setOpen(true)} watch="article-hero" />
      {open && <DownloadDialog guide={guide} title={guide.title} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * The same offer right under the article photo (23 Dec 2026): most readers of the pages with
 * the most Google impressions leave before the box after the text, so the guide and the
 * WhatsApp question are offered before the first paragraph too.
 */
export function ArticleTopActions({
  guide,
  articleTitle,
}: {
  guide: { id: number; pdf: string[]; title: string } | null | undefined;
  articleTitle: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!guide && !BOT) return null;
  const l = t.library;
  return (
    <div className="article-top-actions wrap">
      {guide && (
        <button type="button" className="btn btn-gold" onClick={() => setOpen(true)}>
          {l.articleOffer}: {guide.title} <Icon name="arrow" />
        </button>
      )}
      {BOT && (
        <a
          className="dl-more-wa"
          href={`https://wa.me/${BOT}?text=${encodeURIComponent(l.articleWhatsappText(articleTitle))}`}
          target="_blank"
          rel="noopener"
        >
          {l.articleWhatsapp} <Icon name="arrow" />
        </a>
      )}
      {open && guide && (
        <DownloadDialog guide={guide} title={guide.title} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
