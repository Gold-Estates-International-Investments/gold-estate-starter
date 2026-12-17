/**
 * The country's buying guide as a free PDF in every blog article (17 Dec 2026, growth plan:
 * most visitors arrive on articles, and a guide is the strongest reason to leave a name).
 * A box after the text, a slim bar while reading, and the usual guide form in a dialog: the
 * lead is a normal "gids" lead, the PDF starts at once and the link is mailed.
 */
import { useState } from "react";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import { DownloadBar, DownloadButton, DownloadDialog } from "@/components/guides/guide-download";

export function ArticleGuideOffer({
  guide,
}: {
  guide: { id: number; pdf: string[]; title: string } | null | undefined;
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
        </div>
      </aside>
      <DownloadBar onClick={() => setOpen(true)} watch="top" />
      {open && <DownloadDialog guide={guide} title={guide.title} onClose={() => setOpen(false)} />}
    </>
  );
}
