import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Workspace, WorkspaceRole } from "@/types/domain";

export const WORKSPACE_COOKIE = "m2s_ws";

export interface WorkspaceMembership {
  workspace: Workspace;
  role: WorkspaceRole;
}

export interface WorkspaceContext {
  supabase: SupabaseClient;
  user: User;
  workspace: Workspace;
  role: WorkspaceRole;
  memberships: WorkspaceMembership[];
}

/** Ο συνδεδεμένος χρήστης (επαληθευμένος από τον Auth server), μία φορά ανά request. */
export const getCurrentUser = cache(async (): Promise<{ supabase: SupabaseClient; user: User | null }> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user ?? null };
});

export async function requireUser(): Promise<{ supabase: SupabaseClient; user: User }> {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export const getMemberships = cache(async (): Promise<WorkspaceMembership[]> => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, created_at, workspace:workspaces(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Αποτυχία φόρτωσης workspaces: ${error.message}`);
  return (data ?? [])
    .map((row) => {
      const ws = Array.isArray(row.workspace) ? row.workspace[0] : row.workspace;
      return ws ? { workspace: ws as Workspace, role: row.role as WorkspaceRole } : null;
    })
    .filter((m): m is WorkspaceMembership => m !== null);
});

/**
 * Guard για σελίδες & actions του studio: απαιτεί σύνδεση και workspace.
 * Χωρίς workspace -> /onboarding.
 */
export const requireWorkspace = cache(async (): Promise<WorkspaceContext> => {
  const { supabase, user } = await requireUser();
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect("/onboarding");

  const cookieStore = await cookies();
  const preferred = cookieStore.get(WORKSPACE_COOKIE)?.value;
  const current = memberships.find((m) => m.workspace.id === preferred) ?? memberships[0]!;

  return { supabase, user, workspace: current.workspace, role: current.role, memberships };
});

export function canManageWorkspace(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin";
}
