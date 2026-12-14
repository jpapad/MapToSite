"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { requireWorkspace } from "@/lib/auth/workspace";
import { rowToLead } from "@/lib/data/rows";
import { MockAIProvider, createAIProvider, generateDemoForLead } from "@/lib/providers/ai-demo-generator";
import { photoUrl } from "@/lib/urls";
import {
  ChangeRequestStatusSchema,
  DemoContentSchema,
  PresetKeySchema,
  type DemoContentJSON,
} from "@/types/domain";

const GenerateSchema = z.object({
  leadId: z.uuid(),
  presetKey: PresetKeySchema.optional(),
  useAI: z.boolean().default(false),
});

export interface GenerateDemoData {
  demoId: string;
  slug: string;
  content: DemoContentJSON;
  warnings: string[];
  generator: "mock" | "llm";
}

/** Δημιουργεί ή αναδημιουργεί το demo ενός lead (κρατά το ίδιο slug). */
export async function generateDemoAction(input: unknown): Promise<ActionResult<GenerateDemoData>> {
  const parsed = GenerateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, user, workspace } = await requireWorkspace();

  const { data: leadRow, error: leadError } = await supabase
    .from("leads")
    .select("*")
    .eq("id", parsed.data.leadId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (leadError || !leadRow) return fail("Το lead δεν βρέθηκε.");
  const lead = rowToLead(leadRow);

  const provider = parsed.data.useAI ? createAIProvider() : new MockAIProvider();
  const generated = await generateDemoForLead(lead, {
    provider,
    presetKey: parsed.data.presetKey,
    resolvePhotoUrl: photoUrl,
  });

  const { data: existing } = await supabase
    .from("demos")
    .select("id, slug, content_version")
    .eq("lead_id", lead.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("demos")
      .update({
        content: generated.content,
        preset_key: generated.presetKey,
        generator: generated.generator,
        ai_model: generated.model,
        content_version: (existing.content_version as number) + 1,
      })
      .eq("id", existing.id);
    if (error) return fail("Η αποθήκευση του demo απέτυχε.");
    revalidatePath(`/demos/${lead.id}`);
    return ok({
      demoId: existing.id as string,
      slug: existing.slug as string,
      content: generated.content,
      warnings: generated.warnings,
      generator: generated.generator,
    });
  }

  // Νέο demo — επανάληψη σε (απίθανη) σύγκρουση slug
  let slug = generated.slug;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase
      .from("demos")
      .insert({
        workspace_id: workspace.id,
        lead_id: lead.id,
        slug,
        preset_key: generated.presetKey,
        content: generated.content,
        generator: generated.generator,
        ai_model: generated.model,
        created_by: user.id,
      })
      .select("id, slug")
      .single();
    if (!error && data) {
      revalidatePath(`/demos/${lead.id}`);
      revalidatePath("/demos");
      return ok({ demoId: data.id as string, slug: data.slug as string, content: generated.content, warnings: generated.warnings, generator: generated.generator });
    }
    if (error?.code !== "23505") {
      console.error("[demos] insert failed", error);
      return fail("Η δημιουργία του demo απέτυχε.");
    }
    slug = `${generated.slug.replace(/-[a-z0-9]{4}$/, "")}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return fail("Δεν βρέθηκε διαθέσιμο slug. Δοκίμασε ξανά.");
}

export async function saveDemoContentAction(demoId: string, content: unknown): Promise<ActionResult<{ version: number }>> {
  if (!z.uuid().safeParse(demoId).success) return fail("Μη έγκυρο demo.");
  const parsed = DemoContentSchema.safeParse(content);
  if (!parsed.success) return zodFail(parsed.error, "Το περιεχόμενο έχει σφάλματα — δες τα πεδία με κόκκινο.");

  const { supabase, workspace } = await requireWorkspace();
  const { data: current } = await supabase
    .from("demos")
    .select("content_version, lead_id")
    .eq("id", demoId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!current) return fail("Το demo δεν βρέθηκε.");

  const version = (current.content_version as number) + 1;
  const { error } = await supabase
    .from("demos")
    .update({ content: parsed.data, preset_key: parsed.data.meta.presetKey, content_version: version })
    .eq("id", demoId);
  if (error) return fail("Η αποθήκευση απέτυχε.");

  revalidatePath(`/demos/${current.lead_id}`);
  return ok({ version }, "Αποθηκεύτηκε.");
}

export async function setDemoPublishedAction(demoId: string, published: boolean): Promise<ActionResult<{ published: boolean }>> {
  if (!z.uuid().safeParse(demoId).success) return fail("Μη έγκυρο demo.");
  const { supabase, workspace } = await requireWorkspace();
  const { data, error } = await supabase
    .from("demos")
    .update({ is_published: published })
    .eq("id", demoId)
    .eq("workspace_id", workspace.id)
    .select("lead_id")
    .maybeSingle();
  if (error || !data) return fail("Η ενημέρωση απέτυχε.");
  revalidatePath(`/demos/${data.lead_id}`);
  revalidatePath("/demos");
  revalidatePath("/pipeline");
  return ok({ published }, published ? "Το demo δημοσιεύτηκε." : "Το demo αποσύρθηκε.");
}

const ChangeRequestUpdateSchema = z.object({
  id: z.uuid(),
  status: ChangeRequestStatusSchema,
  internalNote: z.string().max(2000).nullish(),
});

export async function updateChangeRequestAction(input: unknown): Promise<ActionResult<null>> {
  const parsed = ChangeRequestUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { supabase, workspace } = await requireWorkspace();
  const patch: Record<string, unknown> = { status: parsed.data.status };
  if (parsed.data.internalNote !== undefined) patch.internal_note = parsed.data.internalNote;
  const { error } = await supabase
    .from("demo_change_requests")
    .update(patch)
    .eq("id", parsed.data.id)
    .eq("workspace_id", workspace.id);
  if (error) return fail("Η ενημέρωση απέτυχε.");
  revalidatePath("/", "layout");
  return ok(null);
}
