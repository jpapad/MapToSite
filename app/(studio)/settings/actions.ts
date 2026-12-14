"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { canManageWorkspace, requireWorkspace } from "@/lib/auth/workspace";

const SettingsSchema = z.object({
  name: z.string().trim().min(2, "Τουλάχιστον 2 χαρακτήρες").max(120),
  senderDisplayName: z.string().trim().max(120).nullish(),
  defaultMonthlyPrice: z.number().min(0).max(10_000),
  defaultSetupFee: z.number().min(0).max(100_000),
  followupDays: z.number().int().min(1, "Από 1 έως 60 ημέρες").max(60, "Από 1 έως 60 ημέρες"),
  publicBaseUrl: z
    .union([z.literal(""), z.url({ protocol: /^https?$/, error: "Μη έγκυρο URL (π.χ. https://demos.example.gr)" })])
    .nullish(),
});

export async function updateWorkspaceSettingsAction(raw: unknown): Promise<ActionResult> {
  const parsed = SettingsSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, workspace, role } = await requireWorkspace();
  if (!canManageWorkspace(role)) return fail("Μόνο owner/admin μπορεί να αλλάξει τις ρυθμίσεις.");

  const s = parsed.data;
  const { error } = await supabase
    .from("workspaces")
    .update({
      name: s.name,
      sender_display_name: s.senderDisplayName || null,
      default_monthly_price: s.defaultMonthlyPrice,
      default_setup_fee: s.defaultSetupFee,
      followup_days: s.followupDays,
      public_base_url: s.publicBaseUrl ? s.publicBaseUrl.replace(/\/+$/, "") : null,
    })
    .eq("id", workspace.id);
  if (error) return fail("Η αποθήκευση απέτυχε.");

  revalidatePath("/", "layout");
  return ok(undefined, "Οι ρυθμίσεις αποθηκεύτηκαν.");
}
