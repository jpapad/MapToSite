import { Sidebar } from "@/components/studio/sidebar";
import { requireWorkspace } from "@/lib/auth/workspace";

export default async function StudioLayout({ children }: LayoutProps<"/">) {
  const { supabase, user, workspace, memberships } = await requireWorkspace();

  const nowIso = new Date().toISOString();
  const [followups, requests] = await Promise.all([
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .eq("do_not_contact", false)
      .in("stage", ["new_lead", "demo_ready", "contacted", "viewed_demo", "negotiating"])
      .lte("next_followup_at", nowIso),
    supabase
      .from("demo_change_requests")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .eq("status", "new"),
  ]);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar
        workspaceName={workspace.name}
        workspaceId={workspace.id}
        workspaces={memberships.map((m) => ({ id: m.workspace.id, name: m.workspace.name }))}
        userEmail={user.email ?? ""}
        followupsDue={followups.count ?? 0}
        newRequests={requests.count ?? 0}
      />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
