import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { LeadFlow } from "@/components/overview/lead-flow";
import { LeadMap } from "@/components/overview/lead-map";
import { StatTile } from "@/components/ui/stat";
import { requireWorkspace } from "@/lib/auth/workspace";
import {
  FLOW_STEPS,
  biggestDrop,
  buildActivity,
  buildSuggestions,
  computeFlow,
  flowRangeStart,
  mapGroupForStage,
  parseFlowRange,
  shortName,
  type ActivityKind,
  type FlowRange,
  type MapLead,
} from "@/lib/data/overview";
import { cn, one, relativeTimeEl, toNumber } from "@/lib/utils";
import { computeRevenueSummary, formatEuro, type LeadStage, type SubscriptionStatus } from "@/types/domain";

export const metadata: Metadata = { title: "Επισκόπηση" };

const OPEN_STAGES: LeadStage[] = ["new_lead", "demo_ready", "contacted", "viewed_demo", "negotiating"];

type LeadRow = {
  id: string;
  name: string;
  category: string | null;
  lat: number | null;
  lng: number | null;
  stage: LeadStage;
  rating: number | string | null;
  review_count: number | string | null;
  quality_score: number | string | null;
  created_at: string;
  search_keyword: string | null;
  do_not_contact: boolean;
};

type EventDemoRef = { lead_id: string; lead: { name: string } | { name: string }[] | null };

const RANGE_LABELS: Record<FlowRange, string> = { "7": "7 ημ.", "30": "30 ημ.", all: "Όλα" };

function greeting(now: Date): { date: string; hello: string } {
  const tz = "Europe/Athens";
  const date = new Intl.DateTimeFormat("el-GR", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz }).format(now));
  return { date: date.charAt(0).toUpperCase() + date.slice(1), hello: hour < 12 ? "Καλημέρα" : "Καλησπέρα" };
}

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const range = parseFlowRange(params.range);
  const { supabase, workspace } = await requireWorkspace();
  const ws = workspace.id;
  const now = new Date();
  const nowIso = now.toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const [leadsRes, demosRes, outreachRes, subs, views7, ctas7, dueLeads, requests, recentEvents] = await Promise.all([
    supabase
      .from("leads")
      .select("id, name, category, lat, lng, stage, rating, review_count, quality_score, created_at, search_keyword, do_not_contact")
      .eq("workspace_id", ws)
      .order("created_at", { ascending: false })
      .limit(3000),
    supabase.from("demos").select("lead_id, views_count, last_viewed_at").eq("workspace_id", ws),
    supabase.from("outreach_logs").select("lead_id").eq("workspace_id", ws).limit(10000),
    supabase.from("client_subscriptions").select("status, monthly_price, setup_fee").eq("workspace_id", ws),
    supabase.from("demo_events").select("id", { count: "exact", head: true }).eq("workspace_id", ws).eq("event_type", "view").gte("created_at", weekAgo),
    supabase.from("demo_events").select("id", { count: "exact", head: true }).eq("workspace_id", ws).like("event_type", "cta_%").gte("created_at", weekAgo),
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", ws)
      .eq("do_not_contact", false)
      .in("stage", OPEN_STAGES)
      .lte("next_followup_at", nowIso),
    supabase
      .from("demo_change_requests")
      .select("id, lead_id, status, created_at, lead:leads(name)")
      .eq("workspace_id", ws)
      .in("status", ["new", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("demo_events")
      .select("id, event_type, created_at, demo:demos(lead_id, lead:leads(name))")
      .eq("workspace_id", ws)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);
  if (leadsRes.error) throw new Error(leadsRes.error.message);

  const leads = (leadsRes.data ?? []) as unknown as LeadRow[];
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const demoByLead = new Map((demosRes.data ?? []).map((d) => [d.lead_id as string, d]));
  const withDemo = new Set(demoByLead.keys());
  const withOutreach = new Set((outreachRes.data ?? []).map((o) => o.lead_id as string));

  // --- Χάρτης
  const mapLeads: MapLead[] = [];
  for (const l of leads) {
    const group = mapGroupForStage(l.stage);
    if (!group || l.lat === null || l.lng === null) continue;
    mapLeads.push({
      id: l.id,
      name: l.name,
      category: l.category,
      lat: l.lat,
      lng: l.lng,
      stage: l.stage,
      group,
      rating: l.rating === null ? null : toNumber(l.rating),
      reviewCount: toNumber(l.review_count),
      score: toNumber(l.quality_score),
      hasDemo: withDemo.has(l.id),
    });
  }

  // --- Ροή leads
  const since = flowRangeStart(range, now);
  const flowLeads = since ? leads.filter((l) => l.created_at >= since) : leads;
  const flow = computeFlow(flowLeads, withDemo, withOutreach);
  const drop = biggestDrop(flow);

  const highScoreWithoutDemo = leads
    .filter((l) => l.stage === "new_lead" && !l.do_not_contact && !withDemo.has(l.id) && toNumber(l.quality_score) >= 70)
    .sort((a, b) => toNumber(b.quality_score) - toNumber(a.quality_score))
    .map((l) => ({ id: l.id, name: l.name, score: toNumber(l.quality_score) }));

  // --- Προτάσεις
  const requestRows = (requests.data ?? []).map((r) => ({
    id: r.id as string,
    leadId: r.lead_id as string,
    leadName: one(r.lead as { name: string } | { name: string }[] | null)?.name ?? "Επιχείρηση",
    status: r.status as string,
    at: r.created_at as string,
  }));

  const followupsDue = dueLeads.count ?? 0;
  const suggestions = buildSuggestions({
    now,
    recentlyViewed: (demosRes.data ?? [])
      .filter((d) => d.last_viewed_at && leadById.has(d.lead_id as string))
      .map((d) => {
        const lead = leadById.get(d.lead_id as string)!;
        return { leadId: lead.id, name: lead.name, stage: lead.stage, lastViewedAt: d.last_viewed_at as string, views: toNumber(d.views_count) };
      }),
    highScoreWithoutDemo,
    newRequests: requestRows.filter((r) => r.status === "new").map((r) => ({ leadId: r.leadId, name: r.leadName })),
    followupsDue,
  }).slice(0, 3);

  // --- Live δραστηριότητα
  const activity = buildActivity({
    events: (recentEvents.data ?? []).map((e) => {
      const demo = one(e.demo as unknown as EventDemoRef | EventDemoRef[] | null);
      return {
        id: String(e.id),
        type: e.event_type as string,
        at: e.created_at as string,
        leadId: demo?.lead_id ?? null,
        leadName: one(demo?.lead ?? null)?.name ?? null,
      };
    }),
    requests: requestRows,
    newLeads: leads.filter((l) => l.created_at >= weekAgo).map((l) => ({ at: l.created_at, keyword: l.search_keyword })),
    limit: 6,
  });

  // --- Έσοδα
  const revenue = computeRevenueSummary(
    (subs.data ?? []).map((s) => ({
      status: s.status as SubscriptionStatus,
      monthly_price: toNumber(s.monthly_price),
      setup_fee: toNumber(s.setup_fee),
    })),
  );

  const { date, hello } = greeting(now);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-2">
        <div>
          <p className="mb-1.5 text-[13px] text-ink-400">
            {date} · {hello}
          </p>
          <h1 className="font-wide text-[28px] font-extrabold leading-none md:text-[34px]">ΧΑΡΤΗΣ ΕΥΚΑΙΡΙΩΝ</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/pipeline" className="flex h-10 items-center rounded-full border border-ink-700 bg-ink-900 px-4 text-[13px] font-medium hover:border-ink-500">
            Pipeline
          </Link>
          <Link href="/hunter" className="flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[13px] font-bold text-ink-950 hover:brightness-110">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Νέα αναζήτηση
          </Link>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <LeadMap leads={mapLeads} workspaceId={workspace.id} followupDays={workspace.followup_days} />

        <aside className="flex flex-col gap-3">
          <SuggestionsCard suggestions={suggestions} />
          <ActivityCard items={activity} now={now} />
        </aside>
      </div>

      <section aria-labelledby="flow-title" className="flex flex-col gap-3.5 rounded-[22px] border border-ink-800 bg-ink-900 px-6 pb-5 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="flow-title" className="font-wide text-xl font-extrabold">
            ΡΟΗ LEADS
          </h2>
          <nav aria-label="Περίοδος" className="flex gap-0.5 rounded-full bg-ink-800 p-[3px]">
            {(Object.keys(RANGE_LABELS) as FlowRange[]).map((r) => (
              <Link
                key={r}
                href={r === "30" ? "/" : `/?range=${r}`}
                scroll={false}
                aria-current={r === range ? "page" : undefined}
                className={cn("flex h-[30px] items-center rounded-full px-3 text-xs", r === range ? "bg-ink-700 font-semibold text-ink-100" : "text-ink-400 hover:text-ink-100")}
              >
                {RANGE_LABELS[r]}
              </Link>
            ))}
          </nav>
        </div>

        {flow[0] === 0 ? (
          <p className="py-10 text-center text-sm text-ink-400">
            Κανένα lead σε αυτή την περίοδο.{" "}
            <Link href="/hunter" className="text-accent-soft hover:underline">
              Ξεκίνα μια αναζήτηση
            </Link>
          </p>
        ) : (
          <LeadFlow counts={flow} />
        )}

        {drop ? <DropCallout index={drop.index} lost={drop.lost} topNoDemo={highScoreWithoutDemo[0] ?? null} /> : null}
      </section>

      <section aria-label="Βασικά νούμερα" className="grid grid-cols-2 gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <StatTile label="Μηνιαία έσοδα (MRR)" value={formatEuro(revenue.mrr)} context={`ARR ${formatEuro(revenue.arr)}${revenue.pendingLaunch ? ` · ${revenue.pendingLaunch} σε αναμονή launch` : ""}`} href="/clients" emphasis />
        </div>
        <StatTile label="Ενεργοί πελάτες" value={revenue.activeClients} href="/clients" />
        <StatTile label="Προβολές demo · 7 ημ." value={views7.count ?? 0} context={`${ctas7.count ?? 0} κλικ σε Κλήση ή WhatsApp`} />
        <StatTile label="Follow-ups σήμερα" value={followupsDue} href="/pipeline?filter=followups" />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Sparkle({ className }: { className?: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    </svg>
  );
}

function SuggestionsCard({ suggestions }: { suggestions: ReturnType<typeof buildSuggestions> }) {
  return (
    <section aria-labelledby="today" className="flex flex-col gap-3 rounded-[22px] border border-ai-line bg-ai-bg p-4">
      <div className="flex items-center gap-2">
        <Sparkle className="text-ai" />
        <h2 id="today" className="flex-1 text-sm font-semibold">
          Για σήμερα
        </h2>
        <span className="text-xs text-ai/80">από τη δραστηριότητά σου</span>
      </div>
      {suggestions.length === 0 ? (
        <p className="text-sm text-ink-300">Όλα ενημερωμένα. Ώρα για νέα leads;</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {suggestions.map((s, i) => (
            <li key={s.key} className={cn("flex flex-col gap-2", i > 0 && "border-t border-ai-line pt-2.5")}>
              <p className="text-sm leading-snug">
                {s.text[0]}
                <strong>{s.text[1]}</strong>
                {s.text[2]}
              </p>
              <Link
                href={s.href}
                className={cn(
                  "flex h-8 items-center self-start rounded-full px-3.5 text-[13px] font-semibold",
                  s.primary ? "bg-ai text-ai-ink hover:brightness-110" : "border border-[#4c3f78] text-[#ddd6fe] hover:border-ai",
                )}
              >
                {s.actionLabel}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const ACTIVITY_ICON: Record<ActivityKind, { box: string; icon: ReactNode }> = {
  view: {
    box: "bg-[#172033] text-[#93c5fd]",
    icon: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
  },
  cta: { box: "bg-[#0c1f14] text-[#86efac]", icon: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /> },
  request: { box: "bg-ai-bg text-ai", icon: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /> },
  leads: { box: "bg-accent/10 text-accent-soft", icon: <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /> },
};

function ActivityCard({ items, now }: { items: ReturnType<typeof buildActivity>; now: Date }) {
  return (
    <section aria-labelledby="live" className="flex flex-1 flex-col rounded-[22px] border border-ink-800 bg-ink-900 px-4 pb-2 pt-4">
      <div className="flex items-center gap-2 pb-1.5">
        <span className="size-2 rounded-full bg-ok shadow-[0_0_0_4px_rgb(74_222_128/0.15)]" aria-hidden="true" />
        <h2 id="live" className="flex-1 text-sm font-semibold">
          Live δραστηριότητα
        </h2>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-sm text-ink-400">Καμία κίνηση ακόμα. Στείλε ένα demo και θα δεις εδώ πότε το ανοίγουν.</p>
      ) : (
        <ul>
          {items.map((item, i) => (
            <li key={item.key} className={cn(i < items.length - 1 && "border-b border-ink-800")}>
              <Link href={item.href} className="group flex items-center gap-3 py-3">
                <span className={cn("flex size-[34px] shrink-0 items-center justify-center rounded-[10px]", ACTIVITY_ICON[item.kind].box)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ACTIVITY_ICON[item.kind].icon}
                  </svg>
                </span>
                <span className="min-w-0 flex-1 text-[13px] leading-snug">
                  <strong className="group-hover:text-accent-soft">{item.title}</strong> {item.detail}
                  <span className="block text-xs text-ink-400">{relativeTimeEl(item.at, now)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DropCallout({ index, lost, topNoDemo }: { index: number; lost: number; topNoDemo: { id: string; name: string } | null }) {
  const step = `«${FLOW_STEPS[index].label} → ${FLOW_STEPS[index + 1].label}»`;
  const copy: Array<{ text: ReactNode; action: string; href: string }> = [
    {
      text: (
        <>
          <strong>{lost} leads</strong> δεν έχουν ακόμα demo.{topNoDemo ? ` Ξεκίνα από: ${shortName(topNoDemo.name)}.` : ""}
        </>
      ),
      action: "Φτιάξε demo",
      href: topNoDemo ? `/demos/${topNoDemo.id}` : "/pipeline",
    },
    { text: <><strong>{lost} leads</strong> με demo δεν έχουν λάβει ακόμα μήνυμα.</>, action: "Στείλε μηνύματα", href: "/pipeline" },
    { text: <><strong>{lost} επαφές</strong> δεν έχουν δείξει ακόμα ενδιαφέρον. Ένα follow-up συχνά αρκεί.</>, action: "Follow-ups", href: "/pipeline?filter=followups" },
    { text: <><strong>{lost} ενδιαφερόμενοι</strong> δεν έχουν κλείσει ακόμα.</>, action: "Άνοιγμα pipeline", href: "/pipeline" },
  ];
  const c = copy[index];
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-ai-line bg-ai-bg px-3.5 py-3">
      <Sparkle className="text-ai" />
      <p className="min-w-0 flex-[1_1_320px] text-sm leading-snug">
        Η μεγαλύτερη απώλεια είναι στο βήμα {step}: {c.text}
      </p>
      <Link href={c.href} className="flex h-9 items-center rounded-full bg-ai px-3.5 text-[13px] font-semibold text-ai-ink hover:brightness-110">
        {c.action}
      </Link>
    </div>
  );
}
