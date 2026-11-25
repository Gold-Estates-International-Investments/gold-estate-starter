/**
 * Flight routes for the departure board (db/pms/054: flight_routes), read with the public
 * key, memory cache 10 minutes. Empty before 054 (the board then shows its fixed times).
 */
import type { FlightTable } from "@/data/airports";
import { memo } from "./memo.server";

export function flightTable(): Promise<FlightTable> {
  return memo("flightTable", 10 * 60_000, async () => {
    const url =
      process.env["SUPABASE_URL"] ??
      (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
      "";
    const key =
      process.env["SUPABASE_PUBLISHABLE_KEY"] ??
      (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
      "";
    const out: FlightTable = {};
    try {
      const res = await fetch(`${url}/rest/v1/flight_routes?select=origin,dest,direct,minutes`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (!res.ok) return out;
      const rows = (await res.json()) as Array<{
        origin: string;
        dest: string;
        direct: boolean;
        minutes: number | null;
      }>;
      for (const r of rows)
        (out[r.origin] ??= {})[r.dest as keyof FlightTable[string]] = {
          direct: r.direct,
          minutes: r.minutes,
        };
    } catch {
      // Before db/pms/054.
    }
    return out;
  });
}
