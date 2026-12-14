"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { requireWorkspace } from "@/lib/auth/workspace";
import { CLIENT_SELECT, type ClientRow } from "@/lib/data/clients";
import { rowToSubscription } from "@/lib/data/rows";
import { one } from "@/lib/utils";
import { SubscriptionInputSchema } from "@/types/domain";

function toClientRow(row: Record<string, unknown>): ClientRow {
  return {
    ...rowToSubscription(row),
    lead: one(row.lead as ClientRow["lead"] | ClientRow["lead"][]),
    demo: one(row.demo as ClientRow["demo"] | ClientRow["demo"][]),
  };
}

const UpdateSchema = z.object({ subscriptionId: z.uuid(), input: SubscriptionInputSchema });

export async function updateSubscriptionAction(raw: unknown): Promise<ActionResult<ClientRow>> {
  const parsed = UpdateSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, workspace } = await requireWorkspace();
  const i = parsed.data.input;

  // Το DNS/SSL του checklist και τα αντίστοιχα πεδία κρατιούνται συγχρονισμένα.
  const checklist = { ...i.handoverChecklist, dns_configured: i.dnsConfigured, ssl_active: i.sslActive };
  if (i.domainName) checklist.domain_purchased = checklist.domain_purchased ?? true;

  const { data, error } = await supabase
    .from("client_subscriptions")
    .update({
      monthly_price: i.monthlyPrice,
      setup_fee: i.setupFee,
      billing_cycle: i.billingCycle,
      status: i.status,
      domain_name: i.domainName || null,
      dns_configured: i.dnsConfigured,
      ssl_active: i.sslActive,
      handover_checklist: checklist,
      next_billing_at: i.nextBillingAt || null,
      notes: i.notes || null,
    })
    .eq("id", parsed.data.subscriptionId)
    .eq("workspace_id", workspace.id)
    .select(CLIENT_SELECT)
    .maybeSingle();
  if (error) {
    if (error.code === "23514") return fail("Μη έγκυρη τιμή (έλεγξε domain και ποσά).");
    return fail("Η αποθήκευση απέτυχε.");
  }
  if (!data) return fail("Η συνδρομή δεν βρέθηκε.");

  revalidatePath("/clients");
  revalidatePath("/");
  return ok(toClientRow(data), i.status === "active" ? "Αποθηκεύτηκε — ο πελάτης είναι ενεργός." : "Αποθηκεύτηκε.");
}
