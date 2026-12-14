import type { Lead } from "@/types/domain";

/** Ελαφριά μορφή lead για Kanban/λίστα (χωρίς κριτικές/φωτογραφίες). */
export type PipelineLead = Pick<
  Lead,
  | "id"
  | "name"
  | "category"
  | "city"
  | "area"
  | "address"
  | "phone"
  | "phone_e164"
  | "phone_is_mobile"
  | "email"
  | "stage"
  | "quality_score"
  | "website_status"
  | "rating"
  | "review_count"
  | "estimated_deal_value"
  | "next_followup_at"
  | "last_contacted_at"
  | "do_not_contact"
  | "notes"
  | "lost_reason"
  | "preset_key"
  | "sector_key"
  | "stage_changed_at"
  | "google_maps_url"
>;

export const PIPELINE_LEAD_COLUMNS =
  "id, name, category, city, area, address, phone, phone_e164, phone_is_mobile, email, stage, quality_score, website_status, rating, review_count, estimated_deal_value, next_followup_at, last_contacted_at, do_not_contact, notes, lost_reason, preset_key, sector_key, stage_changed_at, google_maps_url";

export interface PipelineDemo {
  id: string;
  slug: string;
  isPublished: boolean;
  views: number;
  lastViewedAt: string | null;
}
