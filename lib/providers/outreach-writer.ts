/**
 * AI συντάκτης μηνυμάτων outreach.
 *
 * Το μοντέλο γράφει το κείμενο με τα placeholders {{demo_url}} / {{sender_name}}
 * αυτούσια· η εφαρμογή τα αντικαθιστά. Έτσι το link και το όνομα δεν μπορούν
 * ποτέ να «επινοηθούν» λάθος.
 */
import { z } from "zod";

import { analyzeReviews } from "./ai-demo-generator";
import type { JsonLLM } from "./json-llm";
import {
  REVIEW_THEME_PHRASES,
  getSectorProfile,
  interpolateTemplate,
  type Lead,
  type TemplateVars,
} from "@/types/domain";

export type OutreachDraftChannel = "whatsapp" | "viber" | "email" | "phone";
export type OutreachDraftKind = "intro" | "followup";

const OutreachDraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
});

const SYSTEM_PROMPT = `You write short, personal outreach messages in Modern Greek from a freelance web designer to a small local business in Greece that has no website of its own.

The designer has already built a free demo website for the business. The goal of the message is to get the owner to open the demo link and reply — not to close a sale.

How to write it:
- Sound like one real person writing to another: warm, plain, specific. Use the polite plural (εσείς). Correct Greek accents and grammar.
- Mention one or two concrete things customers praise in the reviews you are given (paraphrase; never invent quotes, numbers, or facts that are not in the input).
- Keep it short. WhatsApp/Viber: 3 to 5 short paragraphs, under 600 characters in total. Email: under 1100 characters. Phone: a call script of short lines the designer reads aloud, under 900 characters.
- If a demo exists, include the literal placeholder {{demo_url}} on its own line exactly once. Never write any other URL.
- Introduce the sender with the literal placeholder {{sender_name}}. Never invent a name.
- If competitorLine is given, you may use that sentence's fact once, in a friendly (not pushy) way. Do not change its numbers.
- First contact (intro) must end with a short, respectful opt-out, e.g. that you won't message again if they're not interested.
- A follow-up (followup) is shorter, refers back to the earlier message, and offers to change anything in the demo for free.
- At most one emoji. No exclamation-mark spam, no hype, no pressure, no fake urgency, no discounts or prices.
- "subject" is a short email subject line for email; for other channels return an empty string.`;

export interface OutreachDraftInput {
  lead: Pick<Lead, "name" | "category" | "sector_key" | "city" | "area" | "rating" | "review_count" | "reviews">;
  channel: OutreachDraftChannel;
  kind: OutreachDraftKind;
  hasDemo: boolean;
  competitorLine: string | null;
  vars: TemplateVars;
}

export type OutreachDraftResult =
  | { ok: true; subject: string; body: string; model: string }
  | { ok: false; warning: string };

export async function writeOutreachDraft(llm: JsonLLM, input: OutreachDraftInput): Promise<OutreachDraftResult> {
  const analysis = analyzeReviews(input.lead.reviews);
  const payload = {
    channel: input.channel,
    kind: input.kind,
    business: {
      name: input.lead.name,
      category: input.lead.category ?? getSectorProfile(input.lead.sector_key).label,
      city: input.lead.city,
      area: input.lead.area,
      rating: input.lead.rating,
      reviewCount: input.lead.review_count,
    },
    praisedFor: analysis.themes.slice(0, 3).map((t) => ({
      theme: REVIEW_THEME_PHRASES[t.theme].label,
      sampleQuotes: t.quotes.slice(0, 2).map((q) => q.text),
    })),
    hasDemo: input.hasDemo,
    competitorLine: input.competitorLine,
  };

  const result = await llm.generate({
    system: SYSTEM_PROMPT,
    user: `Write the message.\n\n${JSON.stringify(payload, null, 2)}`,
    schema: OutreachDraftSchema,
    maxTokens: 4000,
  });
  if (!result.ok) return result;

  let body = result.data.body.trim();
  // Εγγυήσεις μετά το μοντέλο: σωστό link ή καθόλου link, ποτέ επινοημένα URLs.
  body = body.replace(/https?:\/\/\S+/g, "").replace(/[ \t]+\n/g, "\n");
  if (input.hasDemo && !body.includes("{{demo_url}}")) body = `${body}\n\n{{demo_url}}`;
  if (!input.hasDemo) body = body.replace(/\{\{\s*demo_url\s*\}\}\n?/g, "");

  const text = interpolateTemplate(body, input.vars).text.replace(/\n{3,}/g, "\n\n").trim();
  const subject = input.channel === "email" ? interpolateTemplate(result.data.subject.trim(), input.vars).text.slice(0, 200) : "";
  if (text.length < 40) return { ok: false, warning: "Το μήνυμα του AI βγήκε πολύ σύντομο — δοκίμασε ξανά." };
  return { ok: true, subject, body: text.slice(0, 4000), model: result.model };
}
