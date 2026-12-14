"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { requireWorkspace } from "@/lib/auth/workspace";
import { PIPELINE_LEAD_COLUMNS, type PipelineLead } from "@/lib/data/pipeline";
import { rowToChangeRequest, rowToLead, rowToOutreachLog } from "@/lib/data/rows";
import { analyzeReviews } from "@/lib/providers/ai-demo-generator";
import { createJsonLLM } from "@/lib/providers/json-llm";
import { LeadProviderError, createLeadProvider } from "@/lib/providers/lead-provider";
import { suggestReply, type ReplySuggestion } from "@/lib/providers/assistant";
import { writeOutreachDraft } from "@/lib/providers/outreach-writer";
import { demoUrl, getPublicBaseUrl } from "@/lib/urls";
import { toNumber } from "@/lib/utils";
import {
  CompetitorSnapshotSchema,
  DemoContentSchema,
  buildTemplateVars,
  competitorSentence,
  distanceKm,
  getSectorProfile,
  normalizeGreek,
  type CompetitorSnapshot,
  LeadUpdateInputSchema,
  OutreachLogInputSchema,
  computeNextFollowup,
  type DemoAssistantMessage,
  type DemoChangeRequest,
  DEMO_ASSISTANT_INTENTS,
  DEMO_ASSISTANT_INTENT_LABELS,
  OUTREACH_CHANNEL_LABELS,
  OUTREACH_OUTCOME_LABELS,
  type OutreachLog,
  type ReviewTheme,
} from "@/types/domain";

function normalizePipelineLead(row: Record<string, unknown>): PipelineLead {
  return {
    ...(row as unknown as PipelineLead),
    rating: row.rating === null ? null : toNumber(row.rating),
    estimated_deal_value: row.estimated_deal_value === null ? null : toNumber(row.estimated_deal_value),
    quality_score: toNumber(row.quality_score),
    review_count: toNumber(row.review_count),
  };
}

const UpdateSchema = z.object({ leadId: z.uuid(), patch: LeadUpdateInputSchema });

export async function updateLeadAction(input: unknown): Promise<ActionResult<PipelineLead>> {
  const parsed = UpdateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, workspace } = await requireWorkspace();
  const p = parsed.data.patch;

  const patch: Record<string, unknown> = {};
  if (p.stage !== undefined) patch.stage = p.stage;
  if (p.estimatedDealValue !== undefined) patch.estimated_deal_value = p.estimatedDealValue;
  if (p.notes !== undefined) patch.notes = p.notes;
  if (p.tags !== undefined) patch.tags = p.tags;
  if (p.lostReason !== undefined) patch.lost_reason = p.lostReason;
  if (p.doNotContact !== undefined) {
    patch.do_not_contact = p.doNotContact;
    if (p.doNotContact) patch.next_followup_at = null;
  }
  if (p.nextFollowupAt !== undefined) {
    patch.next_followup_at = p.nextFollowupAt ? new Date(p.nextFollowupAt).toISOString() : null;
  }
  if (Object.keys(patch).length === 0) return fail("Δεν υπάρχουν αλλαγές.");

  const { data, error } = await supabase
    .from("leads")
    .update(patch)
    .eq("id", parsed.data.leadId)
    .eq("workspace_id", workspace.id)
    .select(PIPELINE_LEAD_COLUMNS)
    .maybeSingle();
  if (error || !data) return fail("Η ενημέρωση απέτυχε.");

  revalidatePath("/pipeline");
  revalidatePath("/", "layout");
  if (p.stage === "won") revalidatePath("/clients");
  return ok(normalizePipelineLead(data), p.stage === "won" ? "Κερδήθηκε! Δημιουργήθηκε συνδρομή στους Πελάτες." : undefined);
}

export async function logOutreachAction(input: unknown): Promise<ActionResult<{ log: OutreachLog; lead: PipelineLead }>> {
  const parsed = OutreachLogInputSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, user, workspace } = await requireWorkspace();
  const i = parsed.data;

  const { data: lead } = await supabase
    .from("leads")
    .select("id, do_not_contact")
    .eq("id", i.leadId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!lead) return fail("Το lead δεν βρέθηκε.");
  if (lead.do_not_contact && i.outcome === "sent") return fail("Το lead έχει σημειωθεί «Να μην επικοινωνήσω».");

  const now = new Date();
  const nextFollowup =
    i.followupDays > 0 && i.outcome !== "not_interested" ? computeNextFollowup(now, i.followupDays).toISOString() : null;

  const { data: log, error } = await supabase
    .from("outreach_logs")
    .insert({
      workspace_id: workspace.id,
      lead_id: i.leadId,
      demo_id: i.demoId ?? null,
      channel: i.channel,
      template_key: i.templateKey ?? null,
      subject: i.subject ?? null,
      message_body: i.messageBody ?? null,
      outcome: i.outcome,
      next_followup_at: nextFollowup,
      sent_by: user.id,
      sent_at: now.toISOString(),
    })
    .select("*")
    .single();
  if (error || !log) {
    console.error("[outreach] insert failed", error);
    return fail("Η καταγραφή απέτυχε.");
  }

  if (i.outcome === "not_interested") {
    await supabase.from("leads").update({ do_not_contact: true }).eq("id", i.leadId);
  }

  const { data: updated } = await supabase.from("leads").select(PIPELINE_LEAD_COLUMNS).eq("id", i.leadId).single();
  revalidatePath("/pipeline");
  revalidatePath("/", "layout");
  return ok({ log: rowToOutreachLog(log), lead: normalizePipelineLead(updated ?? {}) });
}

export interface LeadDetails {
  competitors: CompetitorSnapshot | null;
  logs: OutreachLog[];
  changeRequests: DemoChangeRequest[];
  topTheme: ReviewTheme | null;
  reviewSnippets: Array<{ author: string; rating: number; text: string }>;
  /** Ερωτήσεις στον βοηθό του demo (κενό αν δεν έχει τρέξει το migration 005). */
  assistantMessages: DemoAssistantMessage[];
}

function toAssistantMessage(row: Record<string, unknown>): DemoAssistantMessage {
  const intent = String(row.intent);
  return {
    id: String(row.id),
    lead_id: String(row.lead_id),
    session_id: String(row.session_id),
    question: String(row.question),
    answer: String(row.answer),
    intent: (DEMO_ASSISTANT_INTENTS as readonly string[]).includes(intent) ? (intent as DemoAssistantMessage["intent"]) : "other",
    created_at: String(row.created_at),
  };
}

export async function getLeadDetailsAction(leadId: string): Promise<ActionResult<LeadDetails>> {
  if (!z.uuid().safeParse(leadId).success) return fail("Μη έγκυρο lead.");
  const { supabase, workspace } = await requireWorkspace();

  const [{ data: leadRow }, { data: logs }, { data: requests }, { data: demo }, { data: chat }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", leadId).eq("workspace_id", workspace.id).maybeSingle(),
    supabase.from("outreach_logs").select("*").eq("lead_id", leadId).order("sent_at", { ascending: false }).limit(50),
    supabase.from("demo_change_requests").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(20),
    supabase.from("demos").select("content").eq("lead_id", leadId).eq("workspace_id", workspace.id).maybeSingle(),
    // Χωρίς το migration 005 ο πίνακας δεν υπάρχει: το error αγνοείται και η λίστα μένει κενή.
    supabase.from("demo_assistant_messages").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!leadRow) return fail("Το lead δεν βρέθηκε.");
  const lead = rowToLead(leadRow);

  // Κορυφαίο θετικό σημείο: από το demo (αν έχει θέμα), αλλιώς από ανάλυση κριτικών
  const content = demo ? DemoContentSchema.safeParse(demo.content) : null;
  const fromDemo = content?.success ? content.data.highlights.items.find((h) => h.theme)?.theme ?? null : null;
  const topTheme = fromDemo ?? analyzeReviews(lead.reviews).topTheme;

  const snapshot = CompetitorSnapshotSchema.safeParse(leadRow.competitor_snapshot);

  return ok({
    competitors: snapshot.success ? snapshot.data : null,
    logs: (logs ?? []).map(rowToOutreachLog),
    changeRequests: (requests ?? []).map(rowToChangeRequest),
    topTheme,
    reviewSnippets: lead.reviews
      .filter((r) => r.text.trim())
      .slice(0, 3)
      .map((r) => ({ author: r.author, rating: r.rating, text: r.text.slice(0, 220) })),
    assistantMessages: (chat ?? []).map((r) => toAssistantMessage(r as Record<string, unknown>)),
  });
}

/* ========================================================================== */
/* Βοηθός απαντήσεων                                                           */
/* ========================================================================== */

const ReplySuggestInputSchema = z.object({
  leadId: z.uuid(),
  message: z.string().trim().min(2, "Επικόλλησε την απάντηση του πελάτη").max(4000),
  channel: z.enum(["whatsapp", "viber", "email", "phone", "sms", "in_person"]),
});

export async function suggestReplyAction(raw: unknown): Promise<ActionResult<{ suggestion: ReplySuggestion; model: string }>> {
  const parsed = ReplySuggestInputSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, workspace } = await requireWorkspace();
  if (workspace.reply_assistant_enabled === false) return fail("Ο βοηθός απαντήσεων είναι απενεργοποιημένος στις Ρυθμίσεις.");
  const llm = createJsonLLM();
  if (!llm) return fail("Το AI δεν είναι ρυθμισμένο (AI_PROVIDER και κλειδί στο .env.local).");

  const [{ data: leadRow }, { data: demo }, { data: logs }, { data: chat }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", parsed.data.leadId).eq("workspace_id", workspace.id).maybeSingle(),
    supabase.from("demos").select("is_published").eq("lead_id", parsed.data.leadId).eq("workspace_id", workspace.id).maybeSingle(),
    supabase.from("outreach_logs").select("*").eq("lead_id", parsed.data.leadId).order("sent_at", { ascending: false }).limit(6),
    supabase.from("demo_assistant_messages").select("*").eq("lead_id", parsed.data.leadId).order("created_at", { ascending: false }).limit(6),
  ]);
  if (!leadRow) return fail("Το lead δεν βρέθηκε.");
  const lead = rowToLead(leadRow);

  const history = [
    ...(logs ?? []).map(rowToOutreachLog).map(
      (l) =>
        `${l.sent_at.slice(0, 10)} · ${OUTREACH_CHANNEL_LABELS[l.channel]} · ${OUTREACH_OUTCOME_LABELS[l.outcome]}${l.message_body ? ` · μήνυμά μας: «${l.message_body.slice(0, 300)}»` : ""}`,
    ),
    ...(chat ?? []).map((r) => toAssistantMessage(r as Record<string, unknown>)).map(
      (m) => `${m.created_at.slice(0, 10)} · ρώτησε στο demo (${DEMO_ASSISTANT_INTENT_LABELS[m.intent]}): «${m.question.slice(0, 200)}»`,
    ),
  ];

  const result = await suggestReply(llm, {
    businessName: lead.name,
    category: lead.category,
    city: lead.city,
    currentStage: lead.stage,
    channel: parsed.data.channel,
    customerMessage: parsed.data.message,
    monthlyPrice: toNumber(workspace.default_monthly_price),
    setupFee: toNumber(workspace.default_setup_fee),
    senderName: workspace.sender_display_name,
    notes: workspace.assistant_notes ?? null,
    hasDemo: Boolean(demo?.is_published),
    recentHistory: history,
  });
  if (!result.ok) return fail(result.warning);
  return ok({ suggestion: result.suggestion, model: result.model }, `Πρόταση από ${llm.label}. Έλεγξέ την πριν τη στείλεις.`);
}

/* ========================================================================== */
/* AI μήνυμα outreach                                                          */
/* ========================================================================== */

const OutreachDraftInputSchema = z.object({
  leadId: z.uuid(),
  channel: z.enum(["whatsapp", "viber", "email", "phone"]),
  kind: z.enum(["intro", "followup"]),
  useCompetitors: z.boolean().default(true),
});

export async function generateOutreachDraftAction(
  raw: unknown,
): Promise<ActionResult<{ subject: string; body: string; model: string }>> {
  const parsed = OutreachDraftInputSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const llm = createJsonLLM();
  if (!llm) return fail("Το AI δεν είναι ρυθμισμένο (AI_PROVIDER και κλειδί στο .env.local).");

  const { supabase, workspace } = await requireWorkspace();
  const [{ data: leadRow }, { data: demo }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", parsed.data.leadId).eq("workspace_id", workspace.id).maybeSingle(),
    supabase.from("demos").select("slug, is_published").eq("lead_id", parsed.data.leadId).eq("workspace_id", workspace.id).maybeSingle(),
  ]);
  if (!leadRow) return fail("Το lead δεν βρέθηκε.");
  const lead = rowToLead(leadRow);
  if (lead.do_not_contact) return fail("Το lead έχει σημειωθεί «Να μην επικοινωνήσω».");

  const url = demo?.is_published ? demoUrl(await getPublicBaseUrl(workspace), demo.slug as string) : null;
  const snapshot = CompetitorSnapshotSchema.safeParse(leadRow.competitor_snapshot);
  const result = await writeOutreachDraft(llm, {
    lead,
    channel: parsed.data.channel,
    kind: parsed.data.kind,
    hasDemo: Boolean(url),
    competitorLine: parsed.data.useCompetitors && snapshot.success ? competitorSentence(snapshot.data) : null,
    vars: buildTemplateVars({
      lead,
      demoUrl: url,
      topTheme: analyzeReviews(lead.reviews).topTheme,
      senderName: workspace.sender_display_name ?? workspace.name,
    }),
  });
  if (!result.ok) return fail(result.warning);
  return ok({ subject: result.subject, body: result.body, model: result.model }, `Γράφτηκε με ${llm.label}. Έλεγξέ το πριν το στείλεις.`);
}

/* ========================================================================== */
/* Ανταγωνισμός                                                                */
/* ========================================================================== */

const COMPETITOR_RADIUS_KM = 5;

export async function findCompetitorsAction(leadId: string): Promise<ActionResult<CompetitorSnapshot>> {
  if (!z.uuid().safeParse(leadId).success) return fail("Μη έγκυρο lead.");
  const { supabase, workspace } = await requireWorkspace();
  const { data: row } = await supabase
    .from("leads")
    .select("id, name, category, sector_key, city, lat, lng, external_place_id, search_keyword")
    .eq("id", leadId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!row) return fail("Το lead δεν βρέθηκε.");
  if (!row.city) return fail("Το lead δεν έχει πόλη — δεν μπορώ να ψάξω κοντινές επιχειρήσεις.");

  const keyword = ((row.search_keyword as string | null) || (row.category as string | null) || getSectorProfile(row.sector_key as string).label).slice(0, 120);
  const lat = row.lat === null ? null : toNumber(row.lat);
  const lng = row.lng === null ? null : toNumber(row.lng);
  const center = lat !== null && lng !== null ? { lat, lng } : null;

  let candidates;
  try {
    const provider = createLeadProvider();
    const result = await provider.search({
      keyword,
      city: row.city as string,
      ...(center ? { center, radiusKm: COMPETITOR_RADIUS_KM } : {}),
      limit: 20,
    });
    candidates = result.candidates;
  } catch (error) {
    return fail(error instanceof LeadProviderError ? `Η αναζήτηση απέτυχε: ${error.message}` : "Η αναζήτηση απέτυχε.");
  }

  const selfName = normalizeGreek(row.name as string);
  const others = candidates
    .filter((c) => (row.external_place_id ? c.external_place_id !== row.external_place_id : true))
    .filter((c) => normalizeGreek(c.name) !== selfName)
    .map((c) => ({ c, km: center && c.lat !== null && c.lng !== null ? distanceKm(center, { lat: c.lat, lng: c.lng }) : null }))
    // Το locationBias δεν είναι αυστηρό όριο: κρατάμε μόνο όσες είναι πραγματικά κοντά.
    .filter((x) => x.km === null || x.km <= COMPETITOR_RADIUS_KM)
    .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));

  const withSite = others.filter((x) => x.c.website_status === "has_website");
  const snapshot: CompetitorSnapshot = {
    checkedAt: new Date().toISOString(),
    query: keyword,
    radiusKm: COMPETITOR_RADIUS_KM,
    total: others.length,
    withWebsite: withSite.length,
    socialOnly: others.filter((x) => x.c.website_status === "social_only").length,
    none: others.filter((x) => x.c.website_status === "none").length,
    examples: withSite.slice(0, 5).map((x) => ({
      name: x.c.name.slice(0, 200),
      websiteUrl: x.c.website_url,
      distanceKm: x.km === null ? null : Math.round(x.km * 10) / 10,
      rating: x.c.rating,
    })),
  };

  const { error } = await supabase
    .from("leads")
    .update({ competitor_snapshot: snapshot })
    .eq("id", leadId)
    .eq("workspace_id", workspace.id);
  if (error) {
    return fail(
      error.code === "42703" || error.code === "PGRST204"
        ? "Λείπει η στήλη competitor_snapshot — τρέξε το supabase/migrations/003_competitors.sql."
        : "Η αποθήκευση απέτυχε.",
    );
  }
  return ok(snapshot);
}
