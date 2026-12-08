/**
 * Shared layout pieces for the PMS pages (8 Dec 2026): every page has the same order — what
 * needs attention, then the figures, then the details folded away — and busy pages split their
 * content into a few tabs instead of one long column.
 */
import type { ReactNode } from "react";

/** A row of tabs (segmented control). Controlled: the page keeps the active key. */
export function PageTabs<K extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { key: K; label: string; count?: number | undefined; alert?: boolean | undefined }[];
  value: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div className="ap-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {t.count != null && t.count > 0 ? (
            <span className={`ap-tab-count${t.alert ? " is-alert" : ""}`}>{t.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** A block that is closed by default: settings, logs and technical details. */
export function Fold({
  title,
  hint,
  open,
  children,
}: {
  title: string;
  hint?: string | undefined;
  open?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <details className="ap-fold" open={open}>
      <summary>
        <span className="ap-fold-t">{title}</span>
        {hint ? <span className="ap-fold-h">{hint}</span> : null}
      </summary>
      <div className="ap-fold-body">{children}</div>
    </details>
  );
}
