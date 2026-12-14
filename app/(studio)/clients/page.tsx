import type { Metadata } from "next";

import { ClientsBoard } from "@/components/clients/clients-board";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { requireWorkspace } from "@/lib/auth/workspace";
import { CLIENT_SELECT, type ClientRow } from "@/lib/data/clients";
import { rowToSubscription } from "@/lib/data/rows";
import { getPublicBaseUrl } from "@/lib/urls";
import { one } from "@/lib/utils";

export const metadata: Metadata = { title: "Πελάτες" };

export default async function ClientsPage() {
  const { supabase, workspace } = await requireWorkspace();
  const { data, error } = await supabase
    .from("client_subscriptions")
    .select(CLIENT_SELECT)
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  const clients: ClientRow[] = (data ?? []).map((row) => ({
    ...rowToSubscription(row),
    lead: one(row.lead as ClientRow["lead"] | ClientRow["lead"][]),
    demo: one(row.demo as ClientRow["demo"] | ClientRow["demo"][]),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Πελάτες"
        title="Συνδρομές & παραδόσεις"
        description="Κάθε lead που σημειώνεται «Κερδήθηκε» εμφανίζεται εδώ σε αναμονή launch. Ολοκλήρωσε το checklist, ενεργοποίησε τη συνδρομή και παρακολούθησε το MRR."
      />
      {clients.length === 0 ? (
        <EmptyState
          title="Δεν υπάρχουν ακόμα πελάτες"
          description="Μετακίνησε ένα lead στο στάδιο «Κερδήθηκε» στο Pipeline για να δημιουργηθεί αυτόματα συνδρομή."
          action={<ButtonLink href="/pipeline" variant="primary">Άνοιγμα Pipeline</ButtonLink>}
        />
      ) : (
        <ClientsBoard initialClients={clients} baseUrl={await getPublicBaseUrl(workspace)} />
      )}
    </div>
  );
}
