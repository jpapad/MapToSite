"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { requireWorkspace } from "@/lib/auth/workspace";
import { isKnownPlaceType } from "@/lib/data/place-types";
import { createLeadProvider, LeadProviderError, deepScanGrid, type LeadSearchResult } from "@/lib/providers/lead-provider";
import { resolveLocation, suggestLocations, type LocationSuggestion, type ResolvedLocation } from "@/lib/providers/places-locations";
import { LeadCandidateSchema, LeadSearchInputSchema, scoreLead, type LeadCandidate } from "@/types/domain";

export interface SearchLeadsData {
  candidates: LeadCandidate[];
  existingKeys: string[];
  meta: LeadSearchResult["meta"];
  providerLabel: string;
}

export async function searchLeadsAction(input: unknown): Promise<ActionResult<SearchLeadsData>> {
  const parsed = LeadSearchInputSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (parsed.data.placeType && !isKnownPlaceType(parsed.data.placeType)) return fail("Άγνωστη κατηγορία.");

  const { supabase, workspace } = await requireWorkspace();

  let result: LeadSearchResult;
  let providerLabel: string;
  try {
    const provider = createLeadProvider();
    providerLabel = provider.label;
    result = await provider.search(parsed.data);
  } catch (error) {
    if (error instanceof LeadProviderError) {
      console.error("[hunter] provider error", error.provider, error.status, error.details);
      return fail(error.message);
    }
    console.error("[hunter] search failed", error);
    return fail("Η αναζήτηση απέτυχε. Δοκίμασε ξανά σε λίγο.");
  }

  // Η τοποθεσία της αναζήτησης μένει στο lead, για ομαδοποίηση στο pipeline.
  result = { ...result, candidates: result.candidates.map((c) => ({ ...c, search_location: parsed.data.city })) };

  const keys = result.candidates.map((c) => c.dedupe_key);
  let existingKeys: string[] = [];
  if (keys.length) {
    const { data } = await supabase
      .from("leads")
      .select("dedupe_key")
      .eq("workspace_id", workspace.id)
      .in("dedupe_key", keys);
    existingKeys = (data ?? []).map((r) => r.dedupe_key as string);
  }

  return ok({ candidates: result.candidates, existingKeys, meta: result.meta, providerLabel });
}

const SaveLeadsSchema = z.array(LeadCandidateSchema).min(1, "Επίλεξε τουλάχιστον ένα lead").max(100, "Αποθήκευσε έως 100 leads τη φορά.");

/** Τρέχει async εργασίες με όριο ταυτόχρονων κλήσεων (σεβασμός rate limits παρόχου). */
async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current]!);
    }
  });
  await Promise.all(workers);
  return results;
}

export interface SaveLeadsData {
  inserted: number;
  skipped: number;
  enrichFailed: number;
}

export async function saveLeadsAction(input: unknown): Promise<ActionResult<SaveLeadsData>> {
  const parsed = SaveLeadsSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error, "Μη έγκυρα δεδομένα leads.");

  const { supabase, user, workspace } = await requireWorkspace();

  // Εμπλουτισμός (κριτικές/φωτογραφίες) ΜΟΝΟ για όσα αποθηκεύονται.
  let enrichFailed = 0;
  const enriched = await mapWithConcurrency(parsed.data, 4, async (candidate) => {
    try {
      const provider = createLeadProvider(candidate.provider === "manual" ? "mock" : candidate.provider);
      if (!provider.enrich || provider.id !== candidate.provider) return candidate;
      const next = await provider.enrich(candidate);
      const scored = scoreLead({
        review_count: next.review_count,
        rating: next.rating,
        phone_e164: next.phone_e164,
        phone_is_mobile: next.phone_is_mobile,
        email: next.email,
        photos_count: next.photos.length,
        sector_key: next.sector_key,
        website_status: next.website_status,
        business_status: next.business_status,
      });
      return { ...next, quality_score: scored.score, score_breakdown: scored.breakdown };
    } catch (error) {
      enrichFailed += 1;
      console.error("[hunter] enrich failed", candidate.dedupe_key, error);
      return candidate;
    }
  });

  const rows = enriched.map((c) => ({
    ...c,
    workspace_id: workspace.id,
    created_by: user.id,
    stage: "new_lead" as const,
  }));

  const { data, error } = await supabase
    .from("leads")
    .upsert(rows, { onConflict: "workspace_id,dedupe_key", ignoreDuplicates: true })
    .select("id");

  if (error) {
    console.error("[hunter] insert failed", error);
    if (error.code === "42703" || error.code === "PGRST204") {
      return fail("Λείπουν νέες στήλες στη βάση: τρέξε το migration 004_search_taxonomy.sql στο Supabase (SQL Editor).");
    }
    return fail("Η αποθήκευση απέτυχε. Δοκίμασε ξανά.");
  }

  const inserted = data?.length ?? 0;
  revalidatePath("/pipeline");
  revalidatePath("/");
  return ok(
    { inserted, skipped: rows.length - inserted, enrichFailed },
    `Αποθηκεύτηκαν ${inserted} leads${rows.length - inserted ? ` · ${rows.length - inserted} υπήρχαν ήδη` : ""}.`,
  );
}

// ---------------------------------------------------------------------------
// Τοποθεσίες (αυτόματη συμπλήρωση Google)
// ---------------------------------------------------------------------------

const SuggestSchema = z.object({ input: z.string().trim().min(2).max(80), sessionToken: z.uuid() });

export async function suggestLocationsAction(input: unknown): Promise<ActionResult<LocationSuggestion[]>> {
  const parsed = SuggestSchema.safeParse(input);
  if (!parsed.success) return ok([]);
  await requireWorkspace();
  try {
    return ok(await suggestLocations(parsed.data.input, parsed.data.sessionToken));
  } catch (error) {
    console.error("[hunter] autocomplete failed", error);
    return fail("Η αναζήτηση τοποθεσίας δεν απάντησε.");
  }
}

const ResolveSchema = z.object({ placeId: z.string().min(5).max(300), sessionToken: z.uuid(), label: z.string().trim().min(1).max(160) });

export interface ResolvedLocationData extends ResolvedLocation {
  /** Πόσα τμήματα θα έχει μια σάρωση σε βάθος (1 = δεν χρειάζεται). */
  grid: number;
}

export async function resolveLocationAction(input: unknown): Promise<ActionResult<ResolvedLocationData>> {
  const parsed = ResolveSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  await requireWorkspace();
  try {
    const loc = await resolveLocation(parsed.data.placeId, parsed.data.sessionToken, parsed.data.label);
    return ok({ ...loc, grid: loc.bounds ? deepScanGrid(loc.bounds) : 1 });
  } catch (error) {
    console.error("[hunter] resolve location failed", error);
    return fail("Δεν βρέθηκαν τα όρια της περιοχής.");
  }
}
