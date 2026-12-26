/** Shared by the Links panel and its forms (links-panel.tsx, links-forms.tsx). */
export interface Prospect {
  id: number;
  name: string;
  url: string;
  domain: string;
  kind: string;
  market: string;
  language: string | null;
  why: string | null;
  contact: string | null;
  target_url: string | null;
  status: string;
  link_url: string | null;
  link_ok: boolean | null;
  link_checked_at: string | null;
  notes: string | null;
  // Partner page (db/pms/067); absent before 067.
  page_slug: string | null;
  page_locale: string | null;
  page_status: string;
  page_token: string;
  page_title: string | null;
  page_intro: string | null;
  page_body: string | null;
  page_logo_url: string | null;
  their_text: string | null;
  youtube: boolean;
  // Places (db/pms/093); absent before 093.
  place_type?: string | null;
  page_region?: string | null;
  page_town?: string | null;
  page_address?: string | null;
  page_postcode?: string | null;
  page_phone?: string | null;
  page_video_url?: string | null;
  page_video_soon?: boolean;
  page_photos?: Array<{ url?: string | null; alt: string }> | null;
  // Conversation (db/pms/108); absent before 108.
  replied_at?: string | null;
  reply_kind?: string | null;
  reply_summary?: string | null;
  reply_todo?: string | null;
  answered_at?: string | null;
  draft_at?: string | null;
  followups?: number;
}

export const KINDS: Record<string, string> = {
  partner: "Partner",
  ontwikkelaar: "Projectontwikkelaar",
  notaris: "Notaris",
  advocaat: "Advocaat",
  pers: "Pers / media",
  expat: "Expat-site",
  vereniging: "Vereniging / zakenclub",
  gids: "Gids / blog",
  overig: "Overig",
};
export const MARKET: Record<string, string> = { es: "Spanje", ae: "Dubai", both: "Spanje + Dubai" };
