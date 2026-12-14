import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DemoStudio } from "@/components/studio/demo-studio";
import { GenerateDemoPanel } from "@/components/studio/generate-demo-panel";
import { Badge, Card, PageHeader } from "@/components/ui/display";
import { requireWorkspace } from "@/lib/auth/workspace";
import { rowToChangeRequest, rowToDemo, rowToLead } from "@/lib/data/rows";
import { demoUrl, getPublicBaseUrl } from "@/lib/urls";
import { LEAD_STAGE_LABELS, WEBSITE_STATUS_LABELS, formatRatingEl } from "@/types/domain";

// Οι κλήσεις AI (server actions αυτής της σελίδας) μπορεί να πάρουν αρκετά δευτερόλεπτα.
export const maxDuration = 120;

export const metadata: Metadata = { title: "Demo Studio" };

export default async function DemoStudioPage({ params }: PageProps<"/demos/[leadId]">) {
  const { leadId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(leadId)) notFound();

  const { supabase, workspace } = await requireWorkspace();
  const [{ data: leadRow }, { data: demoRow }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", leadId).eq("workspace_id", workspace.id).maybeSingle(),
    supabase.from("demos").select("*").eq("lead_id", leadId).eq("workspace_id", workspace.id).maybeSingle(),
  ]);
  if (!leadRow) notFound();
  const lead = rowToLead(leadRow);
  const demo = demoRow ? rowToDemo(demoRow) : null;
  const aiEnabled = process.env.AI_PROVIDER === "anthropic";

  if (!demo) {
    return (
      <div className="mx-auto max-w-5xl space-y-8">
        <PageHeader
          eyebrow="Demo Studio"
          title={lead.name}
          description={[lead.category, lead.city].filter(Boolean).join(" · ")}
          actions={<Link href="/pipeline" className="text-sm text-ink-400 hover:text-ink-100">← Pipeline</Link>}
        />
        <div className="grid gap-6 md:grid-cols-[1fr_320px]">
          <GenerateDemoPanel leadId={lead.id} defaultPreset={lead.preset_key} aiEnabled={aiEnabled} />
          <Card className="space-y-3 p-5 text-sm">
            <p className="text-xs uppercase tracking-[0.1em] text-ink-400">Στοιχεία lead</p>
            <div className="flex flex-wrap gap-1.5">
              <Badge>{LEAD_STAGE_LABELS[lead.stage]}</Badge>
              <Badge tone="warn">{WEBSITE_STATUS_LABELS[lead.website_status]}</Badge>
            </div>
            <p className="text-ink-300">{lead.address ?? lead.city}</p>
            <p className="text-ink-300">{lead.phone ?? "Χωρίς τηλέφωνο"}</p>
            <p className="text-ink-300">
              {lead.rating !== null ? `${formatRatingEl(lead.rating)}★ · ` : ""}
              {lead.review_count} κριτικές · {lead.reviews.length} διαθέσιμα κείμενα
            </p>
            <p className="text-ink-300">{lead.photos.length} φωτογραφίες</p>
          </Card>
        </div>
      </div>
    );
  }

  const { data: requestRows } = await supabase
    .from("demo_change_requests")
    .select("*")
    .eq("demo_id", demo.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const baseUrl = await getPublicBaseUrl(workspace);

  return (
    <DemoStudio
      key={`${demo.id}-${demo.content_version}`}
      lead={{ id: lead.id, name: lead.name, city: lead.city, phone: lead.phone, stage: lead.stage }}
      demo={{
        id: demo.id,
        slug: demo.slug,
        isPublished: demo.is_published,
        viewsCount: demo.views_count,
        lastViewedAt: demo.last_viewed_at,
        ctaClicks: demo.cta_clicks_count,
        version: demo.content_version,
        content: demo.content,
      }}
      publicUrl={demoUrl(baseUrl, demo.slug)}
      changeRequests={(requestRows ?? []).map(rowToChangeRequest)}
      aiEnabled={aiEnabled}
    />
  );
}
