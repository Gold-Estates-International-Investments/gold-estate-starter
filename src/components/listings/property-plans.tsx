import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import type { PropertyPlan } from "@/lib/listings.server";

/**
 * Floor plans and the garage of a home (db/pms/060), under the description: the plans side
 * by side with what is on each level, the garage with its plan and key figures in large type.
 * A click on a plan opens it full screen.
 */
export function PropertyPlans({ plans }: { plans: PropertyPlan[] | undefined }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<PropertyPlan | null>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);
  if (!plans?.length) return null;
  const floors = plans.filter((p) => p.kind === "floor");
  const garages = plans.filter((p) => p.kind === "garage");

  return (
    <>
      {floors.length > 0 && (
        <section className="pd-plans" aria-labelledby="pd-plans-title">
          <h2 id="pd-plans-title" className="label">
            {t.detail.plans}
          </h2>
          <div className={`pd-plans-grid${floors.length === 1 ? " is-single" : ""}`}>
            {floors.map((p) => (
              <figure key={p.image} className="pd-plan">
                <button
                  type="button"
                  className="pd-plan-img"
                  onClick={() => setOpen(p)}
                  aria-label={`${t.detail.enlargePlan}: ${p.title}`}
                >
                  <img src={p.image} alt={p.title} loading="lazy" decoding="async" />
                </button>
                <figcaption>
                  <strong>{p.title}</strong>
                  {p.text && <span>{p.text}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="pd-plans-note">{t.detail.planNote}</p>
        </section>
      )}

      {garages.map((g) => (
        <section key={g.image} className="pd-garage" aria-labelledby="pd-garage-title">
          <div className="pd-garage-text">
            <p className="label">{t.detail.garage}</p>
            <h2 id="pd-garage-title">{g.title}</h2>
            {g.text && <p>{g.text}</p>}
            {g.facts.length > 0 && (
              <dl className="pd-garage-facts">
                {g.facts.map((f) => (
                  <div key={f.label}>
                    <dt className="num">{f.value}</dt>
                    <dd>{f.label}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <button
            type="button"
            className="pd-garage-plan"
            onClick={() => setOpen(g)}
            aria-label={`${t.detail.enlargePlan}: ${g.title}`}
          >
            <img src={g.image} alt={g.title} loading="lazy" decoding="async" />
          </button>
        </section>
      ))}

      {open && (
        <div
          className="pd-plan-pop"
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
          onClick={() => setOpen(null)}
        >
          <img src={open.image} alt={open.title} onClick={(e) => e.stopPropagation()} />
          <button
            type="button"
            className="pd-video-close"
            aria-label={t.detail.close}
            onClick={() => setOpen(null)}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
    </>
  );
}
