import type { Metadata } from "next";

import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui/display";
import { canManageWorkspace, requireWorkspace } from "@/lib/auth/workspace";
import { formatDateEl } from "@/lib/utils";
import { WORKSPACE_ROLE_LABELS, type WorkspaceRole } from "@/types/domain";

import { AssistantSettingsForm } from "./assistant-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Ρυθμίσεις" };

export default async function SettingsPage() {
  const { supabase, user, workspace, role } = await requireWorkspace();
  const { data: members } = await supabase
    .from("workspace_members")
    .select("id, user_id, role, created_at")
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: true });

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Ρυθμίσεις" title={workspace.name} description="Προεπιλογές τιμολόγησης, outreach και δημόσιων demos για αυτό το workspace." />

      <Card className="p-6">
        <SectionTitle>Workspace</SectionTitle>
        <SettingsForm workspace={workspace} canEdit={canManageWorkspace(role)} />
      </Card>

      <Card className="p-6">
        <SectionTitle aside={<span className="text-xs text-ai">AI</span>}>Βοηθοί επικοινωνίας</SectionTitle>
        <AssistantSettingsForm workspace={workspace} canEdit={canManageWorkspace(role)} />
      </Card>

      <Card className="p-6">
        <SectionTitle aside={<span className="text-xs text-ink-500">{members?.length ?? 0} μέλη</span>}>Μέλη</SectionTitle>
        <ul className="divide-y divide-ink-800">
          {(members ?? []).map((m) => (
            <li key={m.id as string} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate text-ink-200">{m.user_id === user.id ? `${user.email ?? "Εσύ"} (εσύ)` : `Μέλος ${String(m.user_id).slice(0, 8)}`}</span>
                <span className="text-xs text-ink-500">Από {formatDateEl(m.created_at as string)}</span>
              </span>
              <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{WORKSPACE_ROLE_LABELS[m.role as WorkspaceRole]}</Badge>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-500">Οι προσκλήσεις μελών μέσω email θα προστεθούν σε επόμενη έκδοση.</p>
      </Card>
    </div>
  );
}
