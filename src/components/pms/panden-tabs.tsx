import { Link } from "@tanstack/react-router";

/** Tabs for the Panden section: all properties and their (AI) texts. */
export function PandenTabs() {
  const tab =
    "border-b-2 border-transparent px-1 pb-2 text-sm font-semibold text-muted-foreground hover:text-ink";
  return (
    <nav className="mb-6 flex gap-6 border-b border-line" aria-label="Panden">
      <Link
        to="/pms-admin/panden"
        activeOptions={{ exact: true, includeSearch: false }}
        className={tab}
        activeProps={{ className: "!border-gold !text-ink" }}
      >
        Alle panden
      </Link>
      <Link
        to="/pms-admin/panden/teksten"
        className={tab}
        activeProps={{ className: "!border-gold !text-ink" }}
      >
        Teksten
      </Link>
    </nav>
  );
}
