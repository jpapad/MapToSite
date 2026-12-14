import { placeTypeLabel } from "@/lib/data/place-types";
import { getSectorProfile, type Lead } from "@/types/domain";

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
  | "place_type"
  | "search_location"
>;

export const PIPELINE_LEAD_COLUMNS_BASE =
  "id, name, category, city, area, address, phone, phone_e164, phone_is_mobile, email, stage, quality_score, website_status, rating, review_count, estimated_deal_value, next_followup_at, last_contacted_at, do_not_contact, notes, lost_reason, preset_key, sector_key, stage_changed_at, google_maps_url";

/** Με τις στήλες του migration 004 (κατηγορία Google, τοποθεσία αναζήτησης). */
export const PIPELINE_LEAD_COLUMNS = `${PIPELINE_LEAD_COLUMNS_BASE}, place_type, search_location`;

const NO_LOCATION = "Χωρίς τοποθεσία";

/** Τοποθεσία για ομαδοποίηση: η περιοχή της αναζήτησης, αλλιώς η πόλη της διεύθυνσης. */
export function leadLocation(
  l: Pick<PipelineLead, "search_location" | "city">,
): string {
  return (l.search_location ?? l.city ?? "").trim() || NO_LOCATION;
}

/** Κατηγορία για ομαδοποίηση: ελληνικό όνομα τύπου Google, αλλιώς η κατηγορία του lead ή ο κλάδος. */
export function leadCategory(
  l: Pick<PipelineLead, "place_type" | "category" | "sector_key">,
): string {
  return (
    placeTypeLabel(l.place_type) ??
    (l.category?.trim() || getSectorProfile(l.sector_key).label)
  );
}

export interface PipelineDemo {
  id: string;
  slug: string;
  isPublished: boolean;
  views: number;
  lastViewedAt: string | null;
}
