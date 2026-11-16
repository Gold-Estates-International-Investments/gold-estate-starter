import type { Offer } from "@/data/gold-estates";
import { useI18n } from "@/i18n";

/**
 * Dubai selling points as labels on the photo of a card: pre-sale/launch, the payment split
 * ("60/40"), a post-handover share and a DLD waiver. At most three, most persuasive first.
 */
export function OfferChips({ offer }: { offer?: Offer | undefined }) {
  const { t } = useI18n();
  if (!offer) return null;
  const o = t.offer;
  const chips: Array<{ text: string; tone: "gold" | "ink" | "light" }> = [];
  if (offer.stage === "eoi") chips.push({ text: o.eoi, tone: "gold" });
  else if (offer.stage === "launch") chips.push({ text: o.launch, tone: "gold" });
  else if (offer.stage === "ready") chips.push({ text: o.ready, tone: "gold" });
  if (offer.plan) chips.push({ text: offer.plan, tone: "ink" });
  if (offer.post) chips.push({ text: `${offer.post}% ${o.post}`, tone: "ink" });
  if (offer.dldWaiver) chips.push({ text: o.dld, tone: "gold" });
  if (chips.length < 3 && offer.handoverAt)
    chips.push({ text: `${o.handover} ${offer.handoverAt}`, tone: "light" });
  if (!chips.length) return null;
  return (
    <ul className="offer-chips" aria-label={o.plan}>
      {chips.slice(0, 3).map((c) => (
        <li key={c.text} className={`offer-chip is-${c.tone}`}>
          {c.text}
        </li>
      ))}
    </ul>
  );
}

/** Payment plan of a Dubai project on its page: the split as a bar, handover and progress. */
export function PaymentPlan({ offer }: { offer?: Offer | undefined }) {
  const { t } = useI18n();
  if (!offer || (!offer.plan && !offer.handoverAt && !offer.dldWaiver)) return null;
  const o = t.offer;
  const parts = [
    { label: o.booking, value: offer.booking },
    { label: o.construction, value: offer.construction },
    { label: o.atHandover, value: offer.handover },
    { label: o.afterHandover, value: offer.post },
  ].filter((p): p is { label: string; value: number } => Boolean(p.value));
  return (
    <section className="pay-plan" aria-labelledby="pay-plan-title">
      <div className="pay-plan-head">
        <h2 id="pay-plan-title" className="label">
          {o.plan}
        </h2>
        {offer.plan && <span className="pay-plan-split num">{offer.plan}</span>}
      </div>
      {parts.length > 0 && (
        <>
          <div className="pay-plan-bar" aria-hidden="true">
            {parts.map((p, i) => (
              <span key={p.label} className={`seg seg-${i}`} style={{ flexGrow: p.value }} />
            ))}
          </div>
          <dl className="pay-plan-parts">
            {parts.map((p, i) => (
              <div key={p.label}>
                <dt>
                  <span className={`dot seg-${i}`} aria-hidden="true" /> {p.label}
                  {p.label === o.afterHandover && offer.postPeriod ? ` (${offer.postPeriod})` : ""}
                </dt>
                <dd className="num">{p.value}%</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <p className="pay-plan-facts">
        {offer.stage === "ready"
          ? o.ready
          : [
              offer.handoverAt ? `${o.handover}: ${offer.handoverAt}` : null,
              offer.progress != null ? `${o.progress}: ${offer.progress}%` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
      </p>
      {offer.progress != null && offer.stage !== "ready" && (
        <div className="pay-plan-progress" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(2, offer.progress))}%` }} />
        </div>
      )}
      <p className="pay-plan-note">{offer.dldWaiver ? o.dldFree : o.dldNote}</p>
    </section>
  );
}
