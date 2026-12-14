/**
 * Κοινό επίπεδο «δώσε prompt, πάρε JSON επικυρωμένο με Zod» για τα μοντέλα
 * που υποστηρίζει η εφαρμογή:
 *   - Anthropic (Claude) μέσω του επίσημου SDK, structured outputs
 *   - Google Gemini μέσω REST (Vertex AI ή Gemini API), με API key
 *
 * Δεν πετάει ποτέ: κάθε αποτυχία επιστρέφει { ok: false, warning } στα ελληνικά,
 * ώστε ο καλών να πέσει στο κείμενο από κανόνες.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export type JsonLLMResult<T> = { ok: true; data: T; model: string } | { ok: false; warning: string };

export interface JsonLLMRequest<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens?: number;
}

export interface JsonLLM {
  /** «Claude» / «Gemini» — για μηνύματα στο UI */
  readonly label: string;
  readonly model: string;
  generate<T>(request: JsonLLMRequest<T>): Promise<JsonLLMResult<T>>;
}

/* ========================================================================== */
/* Anthropic                                                                   */
/* ========================================================================== */

const FALLBACK_CAPABLE_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
]);

export interface AnthropicJsonLLMOptions {
  model?: string;
  effort?: "low" | "medium" | "high";
  apiKey?: string;
  client?: Anthropic;
}

export class AnthropicJsonLLM implements JsonLLM {
  readonly label = "Claude";
  readonly model: string;
  private readonly client: Anthropic;
  private readonly effort: "low" | "medium" | "high";

  constructor(options: AnthropicJsonLLMOptions = {}) {
    this.model = options.model || "claude-opus-5-5";
    this.effort = options.effort ?? "low";
    this.client = options.client ?? new Anthropic(options.apiKey ? { apiKey: options.apiKey } : {});
  }

  async generate<T>({ system, user, schema, maxTokens = 16000 }: JsonLLMRequest<T>): Promise<JsonLLMResult<T>> {
    try {
      const response = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: this.effort, format: betaZodOutputFormat(schema) },
        // Αν το κύριο μοντέλο αρνηθεί, ο server ξαναδοκιμάζει αυτόματα σε κατάλληλο μοντέλο.
        ...(FALLBACK_CAPABLE_MODELS.has(this.model)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      });
      if (response.stop_reason === "refusal") return { ok: false, warning: "Το μοντέλο αρνήθηκε το αίτημα." };
      if (response.stop_reason === "max_tokens" || !response.parsed_output) {
        return { ok: false, warning: "Ελλιπής απάντηση από το μοντέλο." };
      }
      return { ok: true, data: response.parsed_output as T, model: response.model ?? this.model };
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) return { ok: false, warning: "Όριο αιτημάτων AI — δοκίμασε ξανά σε λίγο." };
      if (error instanceof Anthropic.AuthenticationError) return { ok: false, warning: "Μη έγκυρο ANTHROPIC_API_KEY." };
      if (error instanceof Anthropic.APIError) return { ok: false, warning: `Σφάλμα AI (${error.status ?? "δίκτυο"}).` };
      return { ok: false, warning: "Απρόσμενο σφάλμα AI." };
    }
  }
}

/* ========================================================================== */
/* Google Gemini (REST)                                                        */
/* ========================================================================== */

export type GeminiBackend = "vertex" | "aistudio";

export interface GeminiJsonLLMOptions {
  apiKey: string;
  model?: string;
  /**
   * vertex   = Vertex AI (Google Cloud· χρεώνεται στο billing του project, άρα και στα credits)
   * aistudio = Gemini API (generativelanguage.googleapis.com)
   */
  backend?: GeminiBackend;
  /** Δεύτερο μοντέλο όταν το κύριο είναι υπερφορτωμένο (503). Κενό = καμία εναλλακτική. */
  fallbackModel?: string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Μοντέλο Gemini χωρίς εισαγωγικά/διαστήματα/slashes — μπαίνει στο URL. */
const GEMINI_MODEL_RE = /^[a-z0-9][a-z0-9.\-]{2,80}$/;

export class GeminiJsonLLM implements JsonLLM {
  readonly label = "Gemini";
  readonly model: string;
  private readonly apiKey: string;
  private readonly backend: GeminiBackend;
  private readonly fallbackModel: string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: GeminiJsonLLMOptions) {
    const model = options.model || "gemini-flash-latest";
    if (!GEMINI_MODEL_RE.test(model)) throw new Error(`Μη έγκυρο GEMINI_MODEL: ${model}`);
    this.model = model;
    this.apiKey = options.apiKey;
    this.backend = options.backend ?? "vertex";
    const fallback = options.fallbackModel === undefined ? "gemini-flash-lite-latest" : options.fallbackModel;
    this.fallbackModel = fallback && fallback !== model && GEMINI_MODEL_RE.test(fallback) ? fallback : null;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 90_000;
  }

  private endpoint(model: string): string {
    return this.backend === "vertex"
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  }

  async generate<T>({ system, user, schema, maxTokens = 16000 }: JsonLLMRequest<T>): Promise<JsonLLMResult<T>> {
    // Το σχήμα περιγράφεται στο prompt· η απάντηση επικυρώνεται αυστηρά με Zod.
    const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [
        {
          role: "user",
          parts: [{ text: `${user}\n\nRespond with a single JSON object that conforms to this JSON Schema:\n${jsonSchema}` }],
        },
      ],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0.7 },
    };

    const send = (model: string) =>
      this.fetchImpl(this.endpoint(model), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });

    let response: Response;
    try {
      response = await send(this.model);
      // Υπερφόρτωση (503): μία επανάληψη μετά από λίγο, μετά το εναλλακτικό μοντέλο.
      if (response.status === 503) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        response = await send(this.model);
      }
      if (response.status === 503 && this.fallbackModel) response = await send(this.fallbackModel);
    } catch {
      return { ok: false, warning: "Το Gemini δεν απάντησε (δίκτυο ή timeout)." };
    }

    if (!response.ok) {
      if (response.status === 429) return { ok: false, warning: "Όριο αιτημάτων Gemini — δοκίμασε ξανά σε λίγο." };
      if (response.status === 402) {
        return { ok: false, warning: "Το Gemini δεν έχει διαθέσιμο υπόλοιπο (prepay του AI Studio). Χρησιμοποίησε κλειδί Vertex (GEMINI_BACKEND=vertex)." };
      }
      if (response.status === 401 || response.status === 403) {
        return { ok: false, warning: "Το κλειδί Gemini απορρίφθηκε (έλεγξε ότι είναι ενεργό το σωστό API και ο περιορισμός του κλειδιού)." };
      }
      if (response.status === 503) return { ok: false, warning: "Το Gemini είναι υπερφορτωμένο αυτή τη στιγμή — δοκίμασε ξανά σε λίγο." };
      if (response.status === 404) return { ok: false, warning: `Το μοντέλο ${this.model} δεν βρέθηκε (GEMINI_MODEL).` };
      return { ok: false, warning: `Σφάλμα Gemini (${response.status}).` };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { ok: false, warning: "Μη αναγνώσιμη απάντηση από το Gemini." };
    }

    const parsedPayload = GeminiResponseSchema.safeParse(payload);
    if (!parsedPayload.success) return { ok: false, warning: "Απρόσμενη μορφή απάντησης από το Gemini." };
    const candidate = parsedPayload.data.candidates?.[0];
    if (!candidate) {
      return { ok: false, warning: parsedPayload.data.promptFeedback?.blockReason ? "Το Gemini μπλόκαρε το αίτημα." : "Κενή απάντηση από το Gemini." };
    }
    if (candidate.finishReason === "MAX_TOKENS") return { ok: false, warning: "Ελλιπής απάντηση από το Gemini." };
    if (candidate.finishReason && candidate.finishReason !== "STOP") {
      return { ok: false, warning: "Το Gemini σταμάτησε την απάντηση (φίλτρο ασφαλείας)." };
    }

    const text = (candidate.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    const json = extractJson(text);
    if (json === undefined) return { ok: false, warning: "Το Gemini δεν επέστρεψε έγκυρο JSON." };

    const validated = schema.safeParse(json);
    if (!validated.success) return { ok: false, warning: "Η απάντηση του Gemini δεν πέρασε τον έλεγχο." };
    return { ok: true, data: validated.data, model: parsedPayload.data.modelVersion ?? this.model };
  }
}

const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  modelVersion: z.string().optional(),
});

/** Ανεκτικό: δέχεται και JSON μέσα σε ```json fences. */
function extractJson(text: string): unknown {
  const candidates = [text, text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1));
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      // επόμενη προσπάθεια
    }
  }
  return undefined;
}

/* ========================================================================== */
/* Factory                                                                     */
/* ========================================================================== */

type Env = Record<string, string | undefined>;

/**
 * AI_PROVIDER=anthropic -> Claude, AI_PROVIDER=gemini -> Gemini, αλλιώς null
 * (η εφαρμογή δουλεύει με κείμενα από κανόνες).
 */
export function createJsonLLM(env: Env = process.env): JsonLLM | null {
  if (env.AI_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY) {
    return new AnthropicJsonLLM({
      model: env.AI_MODEL,
      effort: (env.AI_EFFORT as AnthropicJsonLLMOptions["effort"]) ?? "low",
    });
  }
  if (env.AI_PROVIDER === "gemini" && env.GEMINI_API_KEY) {
    return new GeminiJsonLLM({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      fallbackModel: env.GEMINI_FALLBACK_MODEL,
      backend: env.GEMINI_BACKEND === "aistudio" ? "aistudio" : "vertex",
    });
  }
  return null;
}
