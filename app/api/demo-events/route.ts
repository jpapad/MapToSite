import { createHash } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DemoEventTypeSchema } from "@/types/domain";

const BodySchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(90),
  type: DemoEventTypeSchema,
});

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegrambot|viber|skype|slack|discord|headless|lighthouse/i;

/**
 * Καταγραφή προβολών/κλικ. Δεν αποθηκεύεται IP: μόνο ημερήσιο hash (IP + UA + ημερομηνία + salt),
 * αρκετό για αποκοπή διπλότυπων.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent || BOT_UA.test(userAgent)) return new NextResponse(null, { status: 204 });

  const supabase = await createSupabaseServerClient();

  // Μέλη του workspace (ο ίδιος ο χρήστης του studio) δεν μετράνε ως προβολές.
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user) {
    const { data: own } = await supabase.from("demos").select("id").eq("slug", parsed.data.slug).maybeSingle();
    if (own) return new NextResponse(null, { status: 204 });
  }

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip") || "0.0.0.0";
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.VISITOR_HASH_SALT ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "m2s";
  const visitorHash = createHash("sha256").update(`${ip}|${userAgent}|${day}|${salt}`).digest("hex").slice(0, 40);

  const { error } = await supabase.rpc("record_demo_event", {
    p_slug: parsed.data.slug,
    p_event_type: parsed.data.type,
    p_visitor_hash: visitorHash,
    p_referrer: request.headers.get("referer")?.slice(0, 500) ?? null,
    p_user_agent: userAgent.slice(0, 500),
  });
  if (error) console.error("[demo-events] record failed", error.message);

  return new NextResponse(null, { status: 204 });
}
