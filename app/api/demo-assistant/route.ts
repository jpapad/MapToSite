import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { answerDemoQuestion } from "@/lib/providers/assistant";
import { createJsonLLM } from "@/lib/providers/json-llm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const BodySchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(90),
  sessionId: z.uuid(),
  question: z.string().trim().min(1).max(600),
  history: z
    .array(z.object({ role: z.enum(["visitor", "assistant"]), text: z.string().max(1500) }))
    .max(16)
    .default([]),
});

const ContextSchema = z.object({
  business_name: z.string().nullable(),
  category: z.string().nullable(),
  city: z.string().nullable(),
  monthly_price: z.coerce.number(),
  setup_fee: z.coerce.number(),
  sender_name: z.string().nullable(),
  notes: z.string().nullable(),
  allowed: z.boolean(),
});

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse/i;

const FALLBACK =
  "Αυτή τη στιγμή δεν μπορώ να απαντήσω. Αφήστε μου το τηλέφωνό σας ή απαντήστε στο μήνυμα που λάβατε και θα επικοινωνήσουμε μαζί σας.";

/**
 * Βοηθός AI στο δημόσιο demo. Το πλαίσιο (τιμές, σημειώσεις) έρχεται από security-definer RPC
 * μόνο για δημοσιευμένο demo με ενεργό βοηθό· τα όρια χρήσης ελέγχονται πριν κληθεί το μοντέλο.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent || BOT_UA.test(userAgent)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { slug, sessionId, question, history } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: raw, error } = await supabase.rpc("get_demo_assistant", { p_slug: slug, p_session: sessionId });
  if (error) {
    console.error("[demo-assistant] context failed", error.message);
    return NextResponse.json({ error: "unavailable" }, { status: 404 });
  }
  const context = ContextSchema.safeParse(raw);
  if (!context.success) return NextResponse.json({ error: "unavailable" }, { status: 404 });
  if (!context.data.allowed) {
    return NextResponse.json({
      answer: "Έχουμε συζητήσει αρκετά για τώρα. Για οτιδήποτε άλλο, απαντήστε στο μήνυμα που λάβατε ή αφήστε το τηλέφωνό σας και θα σας καλέσουμε.",
      intent: "other",
    });
  }

  const llm = createJsonLLM();
  if (!llm) return NextResponse.json({ answer: FALLBACK, intent: "other" });

  const c = context.data;
  const result = await answerDemoQuestion(
    llm,
    {
      businessName: c.business_name ?? "",
      category: c.category,
      city: c.city,
      monthlyPrice: c.monthly_price,
      setupFee: c.setup_fee,
      senderName: c.sender_name,
      notes: c.notes,
    },
    history,
    question,
  );
  if (!result.ok) {
    console.error("[demo-assistant] llm failed", result.warning);
    return NextResponse.json({ answer: FALLBACK, intent: "other" });
  }

  // Δοκιμές από το studio (συνδεδεμένο μέλος του workspace) δεν καταγράφονται στο CRM.
  const { data: auth } = await supabase.auth.getUser();
  let isMember = false;
  if (auth.user) {
    const { data: own } = await supabase.from("demos").select("id").eq("slug", slug).maybeSingle();
    isMember = Boolean(own);
  }
  if (!isMember) {
    const { error: logError } = await supabase.rpc("log_demo_assistant_message", {
      p_slug: slug,
      p_session: sessionId,
      p_question: question,
      p_answer: result.answer,
      p_intent: result.intent,
    });
    if (logError) console.error("[demo-assistant] log failed", logError.message);
  }

  return NextResponse.json({ answer: result.answer, intent: result.intent, preview: isMember });
}
