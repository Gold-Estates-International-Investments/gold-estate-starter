import { useMutation } from "@tanstack/react-query";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";

export type Availability = "available" | "option" | "sold";

const OPTIONS: Array<[Availability, string, string]> = [
  ["available", "Beschikbaar", "bg-emerald-600"],
  ["option", "In optie", "bg-amber-500"],
  ["sold", "Verkocht", "bg-red-600"],
];

export function availabilityOf(p: { sold?: boolean | null; reserved?: boolean | null }) {
  return p.sold ? "sold" : p.reserved ? "option" : ("available" as Availability);
}

/**
 * Sets a home to available, in option (reserved) or sold, logs the change and keeps the date
 * it was sold (sold_at, db/pms/011_nearby.sql).
 */
function useSetAvailability(id: number, onChanged: () => void) {
  const auth = usePmsAuth();
  return useMutation({
    mutationFn: async (to: Availability) => {
      const changes: Record<string, unknown> = {
        sold: to === "sold",
        reserved: to === "option",
        updated_by: auth.session?.user.id,
      };
      let res = await db
        .from("properties")
        .update({ ...changes, sold_at: to === "sold" ? new Date().toISOString() : null })
        .eq("id", id);
      // Before 011 there is no sold_at column: save the status without it.
      if (res.error && /sold_at/i.test(res.error.message))
        res = await db.from("properties").update(changes).eq("id", id);
      if (res.error) throw res.error;
      await db.from("property_changes").insert({
        property_id: id,
        user_id: auth.session?.user.id,
        action: "updated",
        changes: { availability: to },
      });
    },
    onSuccess: onChanged,
  });
}

/** Three-way switch for the property page. */
export function AvailabilitySwitch({
  id,
  value,
  canEdit,
  onChanged,
}: {
  id: number;
  value: Availability;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const set = useSetAvailability(id, onChanged);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        className="inline-flex border border-line bg-white"
        role="radiogroup"
        aria-label="Beschikbaarheid"
      >
        {OPTIONS.map(([k, label, dot]) => {
          const active = value === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!canEdit || set.isPending}
              onClick={() => !active && set.mutate(k)}
              className={`inline-flex h-9 items-center gap-2 px-4 text-sm transition ${active ? "bg-ink font-semibold text-white" : "text-ink-2 hover:bg-paper"} disabled:cursor-default`}
            >
              <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
      {set.isPending && <span className="text-xs text-muted-foreground">Opslaan…</span>}
      {set.error && <span className="text-xs text-destructive">Niet opgeslagen.</span>}
    </div>
  );
}

/** Compact dropdown for tables (project units). */
export function AvailabilitySelect({
  id,
  value,
  canEdit,
  onChanged,
}: {
  id: number;
  value: Availability;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const set = useSetAvailability(id, onChanged);
  const tone =
    value === "sold"
      ? "bg-red-50 text-red-800"
      : value === "option"
        ? "bg-amber-50 text-amber-800"
        : "bg-emerald-50 text-emerald-800";
  if (!canEdit)
    return (
      <span className={`px-2 py-0.5 text-xs ${tone}`}>
        {OPTIONS.find((o) => o[0] === value)?.[1]}
      </span>
    );
  return (
    <select
      value={value}
      disabled={set.isPending}
      onChange={(e) => set.mutate(e.target.value as Availability)}
      aria-label="Beschikbaarheid"
      className={`h-8 border border-transparent px-2 text-xs font-semibold ${tone}`}
    >
      {OPTIONS.map(([k, label]) => (
        <option key={k} value={k}>
          {label}
        </option>
      ))}
    </select>
  );
}
