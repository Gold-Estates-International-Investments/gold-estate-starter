export type ProjectStatus = "coming_soon" | "selling" | "sold_out";

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; cls: string }> = {
  coming_soon: { label: "Binnenkort", cls: "bg-amber-50 text-amber-800" },
  selling: { label: "In verkoop", cls: "bg-emerald-50 text-emerald-800" },
  sold_out: { label: "Uitverkocht", cls: "bg-ink text-white" },
};

export interface ProjectRow {
  id: number;
  name: string;
  town: string | null;
  province: string | null;
  price_from: number | null;
  status: ProjectStatus;
  featured: boolean;
  cover_image_url: string | null;
  sort_order: number;
}

export interface ProjectUnit {
  id: number;
  project_id: number | null;
  sold: boolean;
  reserved: boolean;
  show_in_listing: boolean;
}
