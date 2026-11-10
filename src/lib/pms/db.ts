import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Browser client for the PMS. Queries run as the logged-in user, so the
 * row level security rules in db/pms/001_pms_core.sql decide what is visible.
 *
 * Untyped on purpose until Cloud regenerates src/integrations/supabase/types.ts
 * after the PMS schema is applied; the row types below mirror that schema.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = supabase as unknown as SupabaseClient<any>;

export type AppRole = "admin" | "employee" | "agent";

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Beheerder",
  employee: "Medewerker",
  agent: "Agent",
};

export const PMS_LOCALES = ["nl-be", "nl", "en", "fr", "es", "pl", "de"] as const;
export type PmsLocale = (typeof PMS_LOCALES)[number];

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  active: boolean;
  created_at: string;
}

export interface UserRole {
  user_id: string;
  role: AppRole;
}

export interface PropertyRow {
  id: number;
  reference: string;
  legacy_reference: string | null;
  source: "manual" | "mediaelx" | "feed";
  operation: "sale" | "rent_long" | "rent_short";
  condition: "new_build" | "resale" | null;
  country_code: string;
  province: string | null;
  town: string | null;
  area: string | null;
  price: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  built_m2: number | null;
  published: boolean;
  featured: boolean;
  sold: boolean;
  reserved: boolean;
  archived_at: string | null;
  updated_at: string;
}

export const OPERATION_LABELS: Record<PropertyRow["operation"], string> = {
  sale: "Verkoop",
  rent_long: "Huur lange termijn",
  rent_short: "Huur korte termijn",
};

export const CONDITION_LABELS: Record<NonNullable<PropertyRow["condition"]>, string> = {
  new_build: "Nieuwbouw",
  resale: "Herverkoop",
};

export function formatEuro(value: number | null): string {
  if (value == null) return "—";
  return new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("nl-BE", { dateStyle: "short", timeStyle: "short" }).format(
    new Date(value),
  );
}
