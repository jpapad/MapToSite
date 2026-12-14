"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser, WORKSPACE_COOKIE } from "@/lib/auth/workspace";
import { slugify } from "@/types/domain";

export interface OnboardingState {
  error?: string;
}

const OnboardingSchema = z.object({
  name: z.string().trim().min(2, "Δώσε όνομα (τουλάχιστον 2 χαρακτήρες)").max(120),
  senderName: z.string().trim().max(120).optional(),
  monthlyPrice: z.coerce.number().min(0).max(10_000).default(29),
});

export async function createWorkspaceAction(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const parsed = OnboardingSchema.safeParse({
    name: formData.get("name"),
    senderName: formData.get("senderName") || undefined,
    monthlyPrice: formData.get("monthlyPrice") || 29,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const { supabase, user } = await requireUser();
  const suffix = Math.random().toString(36).slice(2, 6);
  const { data, error } = await supabase
    .from("workspaces")
    .insert({
      name: parsed.data.name,
      slug: `${slugify(parsed.data.name, 40)}-${suffix}`,
      owner_id: user.id,
      sender_display_name: parsed.data.senderName ?? null,
      default_monthly_price: parsed.data.monthlyPrice,
    })
    .select("id")
    .single();

  if (error || !data) return { error: "Δεν ήταν δυνατή η δημιουργία του workspace. Δοκίμασε ξανά." };

  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_COOKIE, data.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/hunter");
}
