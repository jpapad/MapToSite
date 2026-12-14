import { toNumber } from "@/lib/utils";
import {
  DemoContentSchema,
  HandoverChecklistSchema,
  ScoreBreakdownSchema,
  parseLeadJsonFields,
  type ClientSubscription,
  type Demo,
  type DemoChangeRequest,
  type Lead,
  type OutreachLog,
} from "@/types/domain";

type Row = Record<string, unknown>;

const nullableNumber = (v: unknown): number | null => (v === null || v === undefined ? null : toNumber(v));

/** Γραμμή leads (Supabase) -> Lead με επικυρωμένα jsonb πεδία και αριθμούς. */
export function rowToLead(row: Row): Lead {
  const json = parseLeadJsonFields({
    reviews: row.reviews,
    photos: row.photos,
    opening_hours: row.opening_hours,
    social_links: row.social_links,
  });
  return {
    ...(row as unknown as Lead),
    ...json,
    rating: nullableNumber(row.rating),
    review_count: toNumber(row.review_count),
    quality_score: toNumber(row.quality_score),
    lat: nullableNumber(row.lat),
    lng: nullableNumber(row.lng),
    estimated_deal_value: nullableNumber(row.estimated_deal_value),
    score_breakdown: ScoreBreakdownSchema.catch({ reviews: 0, rating: 0, contact: 0, photos: 0, sector: 0, opportunity: 0, penalty: 0 }).parse(
      row.score_breakdown,
    ),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
  };
}

/** Γραμμή demos -> Demo. Επιστρέφει null αν το content δεν είναι έγκυρο. */
export function rowToDemo(row: Row): Demo | null {
  const content = DemoContentSchema.safeParse(row.content);
  if (!content.success) return null;
  return {
    ...(row as unknown as Demo),
    content: content.data,
    views_count: toNumber(row.views_count),
    cta_clicks_count: toNumber(row.cta_clicks_count),
    content_version: toNumber(row.content_version, 1),
  };
}

export function rowToSubscription(row: Row): ClientSubscription {
  return {
    ...(row as unknown as ClientSubscription),
    monthly_price: toNumber(row.monthly_price),
    setup_fee: toNumber(row.setup_fee),
    handover_checklist: HandoverChecklistSchema.catch({}).parse(row.handover_checklist ?? {}),
  };
}

export const rowToChangeRequest = (row: Row): DemoChangeRequest => row as unknown as DemoChangeRequest;
export const rowToOutreachLog = (row: Row): OutreachLog => row as unknown as OutreachLog;

/** Στήλες demos χωρίς το βαρύ content (για λίστες). */
export const DEMO_LIST_COLUMNS =
  "id, lead_id, slug, preset_key, is_published, published_at, views_count, last_viewed_at, cta_clicks_count, generator, updated_at";
