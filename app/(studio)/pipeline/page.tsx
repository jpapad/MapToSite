import type { Metadata } from "next";

import { PipelineBoard } from "@/components/pipeline/pipeline-board";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { requireWorkspace } from "@/lib/auth/workspace";
import { createJsonLLM } from "@/lib/providers/json-llm";
import {
  PIPELINE_LEAD_COLUMNS,
  PIPELINE_LEAD_COLUMNS_BASE,
  type PipelineDemo,
  type PipelineLead,
} from "@/lib/data/pipeline";
import { getPublicBaseUrl } from "@/lib/urls";
import { toNumber } from "@/lib/utils";

// Οι κλήσεις AI (server actions αυτής της σελίδας) μπορεί να πάρουν αρκετά δευτερόλεπτα.
export const maxDuration = 120;

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage({
  searchParams,
}: PageProps<"/pipeline">) {
  const params = await searchParams;
  const { supabase, workspace } = await requireWorkspace();

  const queryLeads = (columns: string) =>
    supabase
      .from("leads")
      .select(columns)
      .eq("workspace_id", workspace.id)
      .order("quality_score", { ascending: false })
      .limit(1000);
  let { data: leadRows, error } = await queryLeads(PIPELINE_LEAD_COLUMNS);
  // Χωρίς το migration 004 οι νέες στήλες δεν υπάρχουν: φόρτωσε χωρίς αυτές.
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    ({ data: leadRows, error } = await queryLeads(PIPELINE_LEAD_COLUMNS_BASE));
  }
  if (error) throw new Error(error.message);

  const leads: PipelineLead[] = (
    (leadRows ?? []) as unknown as Array<Record<string, unknown>>
  ).map((row) => ({
    ...(row as unknown as PipelineLead),
    place_type: (row.place_type as string | null | undefined) ?? null,
    search_location: (row.search_location as string | null | undefined) ?? null,
    rating: row.rating === null ? null : toNumber(row.rating),
    estimated_deal_value:
      row.estimated_deal_value === null
        ? null
        : toNumber(row.estimated_deal_value),
    quality_score: toNumber(row.quality_score),
    review_count: toNumber(row.review_count),
  }));

  const { data: demoRows } = await supabase
    .from("demos")
    .select("id, lead_id, slug, is_published, views_count, last_viewed_at")
    .eq("workspace_id", workspace.id);
  const demos: Record<string, PipelineDemo> = {};
  for (const d of demoRows ?? []) {
    demos[d.lead_id as string] = {
      id: d.id as string,
      slug: d.slug as string,
      isPublished: Boolean(d.is_published),
      views: toNumber(d.views_count),
      lastViewedAt: (d.last_viewed_at as string | null) ?? null,
    };
  }

  const baseUrl = await getPublicBaseUrl(workspace);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pipeline"
        title="Από το lead στον πελάτη"
        description="Σύρε τις κάρτες ανάμεσα στα στάδια. Άνοιξε μια κάρτα για outreach, σημειώσεις και follow-ups."
        actions={
          <ButtonLink href="/hunter" variant="primary">
            + Νέα leads
          </ButtonLink>
        }
      />
      {leads.length === 0 ? (
        <EmptyState
          title="Το pipeline είναι άδειο"
          description="Βρες επιχειρήσεις χωρίς website από τον Lead Hunter και αποθήκευσέ τες εδώ."
          action={
            <ButtonLink href="/hunter" variant="primary">
              Άνοιγμα Lead Hunter
            </ButtonLink>
          }
        />
      ) : (
        <PipelineBoard
          initialLeads={leads}
          demos={demos}
          baseUrl={baseUrl}
          senderName={workspace.sender_display_name ?? workspace.name}
          followupDays={workspace.followup_days}
          aiLabel={createJsonLLM()?.label ?? null}
          replyAssistantEnabled={workspace.reply_assistant_enabled !== false}
          initialLeadId={typeof params.lead === "string" ? params.lead : null}
          initialFollowupOnly={params.filter === "followups"}
        />
      )}
    </div>
  );
}
