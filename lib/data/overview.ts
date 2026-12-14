import type { LeadStage } from "@/types/domain";

/**
 * Υπολογισμοί της Επισκόπησης (καθαρές συναρτήσεις, χωρίς Supabase):
 * ροή leads, σημεία χάρτη, προτάσεις «Για σήμερα» και live δραστηριότητα.
 */

// ---------------------------------------------------------------------------
// Ροή leads
// ---------------------------------------------------------------------------

export const FLOW_STEPS = [
  { key: "found", label: "Βρέθηκαν" },
  { key: "demo", label: "Με demo" },
  { key: "contacted", label: "Επαφή" },
  { key: "interested", label: "Ενδιαφέρον" },
  { key: "won", label: "Πελάτες" },
] as const;

export type FlowStepKey = (typeof FLOW_STEPS)[number]["key"];
export type FlowRange = "7" | "30" | "all";

export function parseFlowRange(value: unknown): FlowRange {
  return value === "7" || value === "all" ? value : "30";
}

export function flowRangeStart(range: FlowRange, now: Date): string | null {
  if (range === "all") return null;
  return new Date(now.getTime() - Number(range) * 86_400_000).toISOString();
}

const STAGE_LEVEL: Record<LeadStage, number> = {
  new_lead: 0,
  demo_ready: 1,
  contacted: 2,
  viewed_demo: 2,
  negotiating: 3,
  won: 4,
  lost: 0,
};

export interface FlowLeadInput {
  id: string;
  stage: LeadStage;
}

/**
 * Πόσο μακριά έφτασε κάθε lead: το μέγιστο ανάμεσα στο στάδιο και στα «ίχνη»
 * (υπάρχει demo → τουλάχιστον «Με demo», υπάρχει outreach → τουλάχιστον «Επαφή»).
 * Έτσι και τα χαμένα leads μετράνε ως εκεί που πραγματικά έφτασαν, και η ροή
 * είναι πάντα φθίνουσα.
 */
export function computeFlow(
  leads: FlowLeadInput[],
  leadsWithDemo: ReadonlySet<string>,
  leadsWithOutreach: ReadonlySet<string>,
): number[] {
  const counts = [0, 0, 0, 0, 0];
  for (const lead of leads) {
    let level = STAGE_LEVEL[lead.stage] ?? 0;
    if (leadsWithDemo.has(lead.id)) level = Math.max(level, 1);
    if (leadsWithOutreach.has(lead.id)) level = Math.max(level, 2);
    for (let i = 0; i <= level; i++) counts[i] += 1;
  }
  return counts;
}

export function conversionPct(from: number, to: number): number | null {
  return from > 0 ? Math.round((to / from) * 100) : null;
}

/** Το βήμα με τη μεγαλύτερη απώλεια (σε πλήθος leads), ή null αν δεν υπάρχει απώλεια. */
export function biggestDrop(counts: number[]): { index: number; lost: number } | null {
  let best: { index: number; lost: number } | null = null;
  for (let i = 0; i < counts.length - 1; i++) {
    const lost = counts[i] - counts[i + 1];
    if (lost > 0 && (!best || lost > best.lost)) best = { index: i, lost };
  }
  return best;
}

// ---------------------------------------------------------------------------
// Χάρτης
// ---------------------------------------------------------------------------

/** Τρεις ομάδες μόνο, ώστε τα χρώματα να ξεχωρίζουν και με αχρωματοψία. */
export type MapGroup = "open" | "active" | "won";

export const MAP_GROUP_LABELS: Record<MapGroup, string> = {
  open: "Χωρίς επαφή",
  active: "Σε εξέλιξη",
  won: "Πελάτες",
};

export function mapGroupForStage(stage: LeadStage): MapGroup | null {
  if (stage === "won") return "won";
  if (stage === "lost") return null;
  if (stage === "new_lead" || stage === "demo_ready") return "open";
  return "active";
}

export interface MapLead {
  id: string;
  name: string;
  category: string | null;
  lat: number;
  lng: number;
  stage: LeadStage;
  group: MapGroup;
  rating: number | null;
  reviewCount: number;
  score: number;
  hasDemo: boolean;
}

/** Σύντομο όνομα για κείμενα: κόβει μετά από μια παύλα ή στους ~38 χαρακτήρες. */
export function shortName(name: string, max = 38): string {
  const first = name.split(/\s[-–|·]\s/)[0].trim();
  const base = first.length >= 3 ? first : name.trim();
  return base.length > max ? `${base.slice(0, max - 1).trimEnd()}…` : base;
}

// ---------------------------------------------------------------------------
// Προτάσεις «Για σήμερα»
// ---------------------------------------------------------------------------

export interface Suggestion {
  key: string;
  /** Κείμενο με το όνομα/πλήθος σε έντονα: [πριν, έντονο, μετά]. */
  text: [string, string, string];
  actionLabel: string;
  href: string;
  primary?: boolean;
}

export interface SuggestionInput {
  now: Date;
  recentlyViewed: Array<{ leadId: string; name: string; lastViewedAt: string; views: number; stage: LeadStage }>;
  highScoreWithoutDemo: Array<{ id: string; name: string; score: number }>;
  newRequests: Array<{ leadId: string; name: string }>;
  followupsDue: number;
}

const FOLLOWUP_STAGES: LeadStage[] = ["demo_ready", "contacted", "viewed_demo"];

export function buildSuggestions(input: SuggestionInput): Suggestion[] {
  const out: Suggestion[] = [];
  const dayAgo = input.now.getTime() - 86_400_000;

  const hot = input.recentlyViewed
    .filter((v) => FOLLOWUP_STAGES.includes(v.stage) && new Date(v.lastViewedAt).getTime() >= dayAgo)
    .sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt))[0];
  if (hot) {
    out.push({
      key: `hot-${hot.leadId}`,
      text: ["", shortName(hot.name), ` είδε το demo το τελευταίο 24ωρο${hot.views > 1 ? ` (${hot.views} προβολές συνολικά)` : ""}. Καλή στιγμή για follow-up.`],
      actionLabel: "Γράψε μήνυμα",
      href: `/pipeline?lead=${hot.leadId}`,
      primary: true,
    });
  }

  const request = input.newRequests[0];
  if (request) {
    out.push({
      key: `req-${request.leadId}`,
      text: ["", shortName(request.name), " ζήτησε αλλαγές στο demo."],
      actionLabel: "Άνοιγμα αιτήματος",
      href: `/demos/${request.leadId}`,
    });
  }

  if (input.highScoreWithoutDemo.length > 0) {
    const top = input.highScoreWithoutDemo[0];
    const n = input.highScoreWithoutDemo.length;
    out.push({
      key: "no-demo",
      text:
        n === 1
          ? ["", shortName(top.name), ` έχει score ${top.score} και δεν έχει ακόμα demo.`]
          : ["", `${n} leads`, ` με score πάνω από 70 δεν έχουν ακόμα demo. Ξεκίνα από: ${shortName(top.name)}.`],
      actionLabel: "Φτιάξε demo",
      href: `/demos/${top.id}`,
    });
  }

  if (input.followupsDue > 0) {
    out.push({
      key: "followups",
      text: ["", input.followupsDue === 1 ? "1 follow-up" : `${input.followupsDue} follow-ups`, " λήγουν σήμερα."],
      actionLabel: "Προβολή",
      href: "/pipeline?filter=followups",
    });
  }

  if (out.length > 0 && !out.some((s) => s.primary)) out[0].primary = true;
  return out;
}

// ---------------------------------------------------------------------------
// Live δραστηριότητα
// ---------------------------------------------------------------------------

export type ActivityKind = "view" | "cta" | "request" | "leads";

export interface ActivityItem {
  key: string;
  kind: ActivityKind;
  at: string;
  title: string;
  detail: string;
  href: string;
}

const CTA_LABELS: Record<string, string> = {
  cta_call: "πάτησε «Κλήση» στο demo",
  cta_whatsapp: "πάτησε WhatsApp στο demo",
  cta_directions: "πάτησε «Οδηγίες» στο demo",
  cta_email: "πάτησε email στο demo",
  change_request_open: "άνοιξε τη φόρμα αλλαγών",
};

export function buildActivity(input: {
  events: Array<{ id: string; type: string; at: string; leadId: string | null; leadName: string | null }>;
  requests: Array<{ id: string; leadId: string; leadName: string; at: string }>;
  newLeads: Array<{ at: string; keyword: string | null }>;
  limit?: number;
}): ActivityItem[] {
  const items: ActivityItem[] = [];

  for (const e of input.events) {
    if (!e.leadId || !e.leadName) continue;
    if (e.type === "view") {
      items.push({ key: `e-${e.id}`, kind: "view", at: e.at, title: shortName(e.leadName), detail: "άνοιξε το demo", href: `/pipeline?lead=${e.leadId}` });
    } else if (CTA_LABELS[e.type]) {
      items.push({ key: `e-${e.id}`, kind: "cta", at: e.at, title: shortName(e.leadName), detail: CTA_LABELS[e.type], href: `/pipeline?lead=${e.leadId}` });
    }
  }

  for (const r of input.requests) {
    items.push({ key: `r-${r.id}`, kind: "request", at: r.at, title: shortName(r.leadName), detail: "ζήτησε αλλαγές στο demo", href: `/demos/${r.leadId}` });
  }

  // Νέα leads: ομαδοποίηση ανά ημέρα + λέξη αναζήτησης, ώστε μια αναζήτηση να είναι μία γραμμή.
  const groups = new Map<string, { at: string; keyword: string | null; count: number }>();
  for (const l of input.newLeads) {
    const key = `${l.at.slice(0, 10)}|${l.keyword ?? ""}`;
    const g = groups.get(key);
    if (g) {
      g.count += 1;
      if (l.at > g.at) g.at = l.at;
    } else {
      groups.set(key, { at: l.at, keyword: l.keyword, count: 1 });
    }
  }
  for (const [key, g] of groups) {
    items.push({
      key: `l-${key}`,
      kind: "leads",
      at: g.at,
      title: g.count === 1 ? "1 νέο lead" : `${g.count} νέα leads`,
      detail: g.keyword ? `από αναζήτηση «${g.keyword}»` : "από τον Lead Hunter",
      href: "/pipeline",
    });
  }

  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, input.limit ?? 6);
}
