import type { Metadata } from "next";

import { HunterClient } from "@/components/hunter/hunter-client";
import { PageHeader } from "@/components/ui/display";
import { requireWorkspace } from "@/lib/auth/workspace";
import { createLeadProvider } from "@/lib/providers/lead-provider";

export const metadata: Metadata = { title: "Lead Hunter" };

export default async function HunterPage() {
  await requireWorkspace();
  let providerLabel = "—";
  let providerError: string | null = null;
  try {
    providerLabel = createLeadProvider().label;
  } catch (error) {
    providerError = error instanceof Error ? error.message : "Ο πάροχος δεν είναι ρυθμισμένος.";
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader
        eyebrow="Lead Hunter"
        title="Βρες επιχειρήσεις χωρίς website"
        description="Αναζήτησε ανά κλάδο και περιοχή. Τα αποτελέσματα βαθμολογούνται με βάση κριτικές, βαθμολογία, στοιχεία επικοινωνίας και εμπορική αξία του κλάδου."
        actions={
          <span className="rounded-full border border-ink-700 px-3 py-1 text-xs text-ink-400">
            Πάροχος: <span className="text-ink-200">{providerLabel}</span>
          </span>
        }
      />
      {providerError ? (
        <p className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{providerError}</p>
      ) : (
        <HunterClient />
      )}
    </div>
  );
}
