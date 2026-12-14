import type { Metadata } from "next";
import Link from "next/link";

import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { requireWorkspace } from "@/lib/auth/workspace";
import { DEMO_LIST_COLUMNS } from "@/lib/data/rows";
import { demoUrl, getPublicBaseUrl } from "@/lib/urls";
import { relativeTimeEl, toNumber } from "@/lib/utils";
import { PRESET_LABELS, type PresetKey } from "@/types/domain";

export const metadata: Metadata = { title: "Demos" };

export default async function DemosPage() {
  const { supabase, workspace } = await requireWorkspace();
  const { data: demos } = await supabase
    .from("demos")
    .select(DEMO_LIST_COLUMNS)
    .eq("workspace_id", workspace.id)
    .order("updated_at", { ascending: false })
    .limit(200);

  const leadIds = (demos ?? []).map((d) => d.lead_id as string);
  const { data: leads } = leadIds.length
    ? await supabase.from("leads").select("id, name, city, stage").in("id", leadIds)
    : { data: [] as Array<{ id: string; name: string; city: string | null; stage: string }> };
  const leadById = new Map((leads ?? []).map((l) => [l.id as string, l]));
  const baseUrl = await getPublicBaseUrl(workspace);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Demos"
        title="Όλα τα demo websites"
        description="Δημοσίευσε, μοιράσου και παρακολούθησε τις προβολές κάθε demo."
        actions={<ButtonLink href="/pipeline" variant="secondary">Δημιουργία από pipeline</ButtonLink>}
      />
      {!demos?.length ? (
        <EmptyState
          title="Δεν υπάρχουν demos ακόμα"
          description="Αποθήκευσε leads από τον Hunter και φτιάξε το πρώτο demo από το pipeline."
          action={<ButtonLink href="/hunter" variant="primary">Άνοιγμα Lead Hunter</ButtonLink>}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink-700">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-ink-700 bg-ink-900 text-[11px] uppercase tracking-[0.08em] text-ink-400">
              <tr>
                <th className="px-4 py-3 font-medium">Επιχείρηση</th>
                <th className="px-4 py-3 font-medium">Preset</th>
                <th className="px-4 py-3 font-medium">Κατάσταση</th>
                <th className="px-4 py-3 text-right font-medium">Προβολές</th>
                <th className="px-4 py-3 text-right font-medium">Κλικ</th>
                <th className="px-4 py-3 font-medium">Τελ. προβολή</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {demos.map((d) => {
                const lead = leadById.get(d.lead_id as string);
                return (
                  <tr key={d.id as string} className="hover:bg-ink-850">
                    <td className="px-4 py-3">
                      <Link href={`/demos/${d.lead_id}`} className="font-medium text-ink-100 hover:text-accent">
                        {lead?.name ?? "—"}
                      </Link>
                      <p className="text-xs text-ink-500">{lead?.city}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-300">{PRESET_LABELS[d.preset_key as PresetKey]}</td>
                    <td className="px-4 py-3">
                      <Badge tone={d.is_published ? "ok" : "neutral"}>{d.is_published ? "Δημοσιευμένο" : "Πρόχειρο"}</Badge>
                    </td>
                    <td className="tabular px-4 py-3 text-right text-ink-100">{toNumber(d.views_count)}</td>
                    <td className="tabular px-4 py-3 text-right text-ink-300">{toNumber(d.cta_clicks_count)}</td>
                    <td className="px-4 py-3 text-ink-400">{d.last_viewed_at ? relativeTimeEl(d.last_viewed_at as string) : "—"}</td>
                    <td className="px-4 py-3 text-right">
                      {d.is_published ? (
                        <a href={`${demoUrl(baseUrl, d.slug as string)}?preview=1`} target="_blank" rel="noopener noreferrer" className="text-xs text-ink-400 hover:text-ink-100">
                          Άνοιγμα ↗
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
