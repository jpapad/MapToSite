import "server-only";

import { headers } from "next/headers";

import type { Workspace } from "@/types/domain";

/** Βάση για δημόσια links demo: ρύθμιση workspace -> NEXT_PUBLIC_APP_URL -> τρέχον host. */
export async function getPublicBaseUrl(workspace?: Pick<Workspace, "public_base_url"> | null): Promise<string> {
  const configured = workspace?.public_base_url || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/+$/, "");
  return getRequestOrigin();
}

export async function getRequestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export function demoPath(slug: string): string {
  return `/d/${slug}`;
}

export function demoUrl(baseUrl: string, slug: string): string {
  return `${baseUrl}${demoPath(slug)}`;
}

/** URL για φωτογραφίες: δημόσιο url ή proxy για Places photo refs (χωρίς έκθεση API key). */
export function photoUrl(photo: { url?: string | null; ref?: string | null }): string | null {
  if (photo.url) return photo.url;
  if (photo.ref) return `/api/photos?ref=${encodeURIComponent(photo.ref)}`;
  return null;
}
