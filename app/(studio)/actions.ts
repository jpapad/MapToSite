"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { getMemberships, WORKSPACE_COOKIE } from "@/lib/auth/workspace";

export async function switchWorkspaceAction(formData: FormData): Promise<void> {
  const id = String(formData.get("workspaceId") ?? "");
  const memberships = await getMemberships();
  if (!memberships.some((m) => m.workspace.id === id)) return;
  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
