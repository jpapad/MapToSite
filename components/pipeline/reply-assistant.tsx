"use client";

import { useState, useTransition } from "react";

import { suggestReplyAction, updateLeadAction } from "@/app/(studio)/pipeline/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Field, FormMessage, Select, Textarea } from "@/components/ui/form";
import type { PipelineLead } from "@/lib/data/pipeline";
import type { ReplySuggestion } from "@/lib/providers/assistant";
import { cn, formatDateTimeEl } from "@/lib/utils";
import {
  DEMO_ASSISTANT_INTENT_LABELS,
  HOT_ASSISTANT_INTENTS,
  LEAD_STAGE_LABELS,
  type DemoAssistantMessage,
  type LeadStage,
} from "@/types/domain";

type ReplyChannel = "whatsapp" | "viber" | "email" | "phone" | "sms" | "in_person";
const CHANNEL_LABELS: Record<ReplyChannel, string> = {
  whatsapp: "WhatsApp",
  viber: "Viber",
  email: "Email",
  phone: "Τηλέφωνο",
  sms: "SMS",
  in_person: "Από κοντά",
};
const SENTIMENT: Record<ReplySuggestion["sentiment"], { label: string; tone: "ok" | "neutral" | "danger" }> = {
  positive: { label: "Θετικός", tone: "ok" },
  neutral: { label: "Ουδέτερος", tone: "neutral" },
  negative: { label: "Αρνητικός", tone: "danger" },
};

/**
 * Βοηθός απαντήσεων: ο χρήστης επικολλά τι απάντησε ο πελάτης και παίρνει πρόταση.
 * Κάθε ενέργεια (στάδιο, follow-up, αποστολή) γίνεται μόνο με δικό του κλικ.
 */
export function ReplyAssistantPanel({
  lead,
  aiLabel,
  enabled,
  chat,
  defaultChannel,
  onLeadChange,
  onStageChange,
  onUseReply,
}: {
  lead: PipelineLead;
  aiLabel: string | null;
  enabled: boolean;
  chat: DemoAssistantMessage[] | null;
  defaultChannel: ReplyChannel;
  onLeadChange: (lead: PipelineLead) => void;
  onStageChange: (stage: LeadStage) => void;
  /** Μεταφέρει την απάντηση στο Outreach για αποστολή & καταγραφή. */
  onUseReply: (text: string, channel: "whatsapp" | "viber" | "email" | "phone") => void;
}) {
  const [customerMessage, setCustomerMessage] = useState("");
  const [channel, setChannel] = useState<ReplyChannel>(defaultChannel);
  const [suggestion, setSuggestion] = useState<ReplySuggestion | null>(null);
  const [reply, setReply] = useState("");
  const [applied, setApplied] = useState<{ stage?: boolean; followup?: boolean; dnc?: boolean }>({});
  const [message, setMessage] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function analyse() {
    startTransition(async () => {
      const result = await suggestReplyAction({ leadId: lead.id, message: customerMessage, channel });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setSuggestion(result.data.suggestion);
      setReply(result.data.suggestion.reply);
      setApplied({});
      setMessage({ tone: "info", text: result.message ?? "Έτοιμη πρόταση." });
    });
  }

  function patchLead(patch: { nextFollowupAt?: string; doNotContact?: boolean }, mark: keyof typeof applied) {
    startTransition(async () => {
      const result = await updateLeadAction({ leadId: lead.id, patch });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      onLeadChange(result.data);
      setApplied((a) => ({ ...a, [mark]: true }));
    });
  }

  const composeChannel = channel === "sms" || channel === "in_person" ? (channel === "sms" ? "viber" : "phone") : channel;

  return (
    <div className="space-y-5">
      <DemoChat chat={chat} />

      {!enabled ? (
        <FormMessage>Ο βοηθός απαντήσεων είναι απενεργοποιημένος. Ενεργοποίησέ τον στις Ρυθμίσεις → Βοηθοί επικοινωνίας.</FormMessage>
      ) : (
        <div className="space-y-4 rounded-xl border border-ai-line bg-ai-bg p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-ai">Τι απάντησε ο πελάτης;</p>
            <Select value={channel} onChange={(e) => setChannel(e.target.value as ReplyChannel)} className="h-8 w-36 text-xs" aria-label="Κανάλι">
              {(Object.keys(CHANNEL_LABELS) as ReplyChannel[]).map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABELS[c]}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            value={customerMessage}
            onChange={(e) => setCustomerMessage(e.target.value)}
            rows={4}
            maxLength={4000}
            placeholder="Επικόλλησε εδώ το μήνυμά του ή γράψε τι σου είπε στο τηλέφωνο…"
            className="text-[13px]"
          />
          <Button
            onClick={analyse}
            loading={pending && !suggestion}
            disabled={!aiLabel || pending || customerMessage.trim().length < 2}
            title={aiLabel ? undefined : "Ρύθμισε AI_PROVIDER και κλειδί στο .env.local"}
          >
            Πρότεινε απάντηση
          </Button>
        </div>
      )}

      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}

      {suggestion && enabled ? (
        <div className="space-y-4 rounded-xl border border-ink-700 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SENTIMENT[suggestion.sentiment].tone}>{SENTIMENT[suggestion.sentiment].label}</Badge>
            <p className="text-sm text-ink-200">{suggestion.summary}</p>
          </div>

          <ul className="space-y-2 text-sm">
            {suggestion.suggestedStage !== lead.stage ? (
              <SuggestionRow
                text={`Μετακίνηση σε «${LEAD_STAGE_LABELS[suggestion.suggestedStage]}»`}
                done={applied.stage}
                disabled={pending}
                onApply={() => {
                  onStageChange(suggestion.suggestedStage);
                  setApplied((a) => ({ ...a, stage: true }));
                }}
              />
            ) : null}
            {suggestion.followupInDays ? (
              <SuggestionRow
                text={`Follow-up σε ${suggestion.followupInDays} ${suggestion.followupInDays === 1 ? "ημέρα" : "ημέρες"}`}
                done={applied.followup}
                disabled={pending}
                onApply={() => {
                  const d = new Date();
                  d.setDate(d.getDate() + suggestion.followupInDays!);
                  d.setHours(10, 0, 0, 0);
                  patchLead({ nextFollowupAt: d.toISOString() }, "followup");
                }}
              />
            ) : null}
            {suggestion.doNotContact && !lead.do_not_contact ? (
              <SuggestionRow
                text="Σήμανση «Να μην επικοινωνήσω»"
                done={applied.dnc}
                disabled={pending}
                tone="danger"
                onApply={() => patchLead({ doNotContact: true }, "dnc")}
              />
            ) : null}
          </ul>

          <Field label="Προτεινόμενη απάντηση (επεξεργάσιμη)">
            <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={7} className="text-[13px]" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onUseReply(reply, composeChannel)} disabled={!reply.trim() || lead.do_not_contact}>
              Συνέχεια στο Outreach →
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(reply);
                  setMessage({ tone: "info", text: "Αντιγράφηκε." });
                } catch {
                  setMessage({ tone: "error", text: "Αποτυχία αντιγραφής." });
                }
              }}
            >
              Αντιγραφή
            </Button>
          </div>
          <p className="text-xs text-ink-500">Στο Outreach την στέλνεις και την καταγράφεις στο ιστορικό, όπως κάθε μήνυμα.</p>
        </div>
      ) : null}
    </div>
  );
}

function SuggestionRow({
  text,
  done,
  disabled,
  tone,
  onApply,
}: {
  text: string;
  done?: boolean;
  disabled?: boolean;
  tone?: "danger";
  onApply: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg bg-ink-950/60 px-3 py-2">
      <span className={cn(tone === "danger" ? "text-danger" : "text-ink-200")}>{text}</span>
      {done ? (
        <span className="text-xs text-ok">✓ Έγινε</span>
      ) : (
        <Button size="sm" variant="secondary" onClick={onApply} disabled={disabled}>
          Εφαρμογή
        </Button>
      )}
    </li>
  );
}

/** Ερωτήσεις του ιδιοκτήτη στον βοηθό του demo. */
export function DemoChat({ chat }: { chat: DemoAssistantMessage[] | null }) {
  if (!chat || chat.length === 0) return null;
  const hot = chat.some((m) => HOT_ASSISTANT_INTENTS.includes(m.intent));
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">
        Ερωτήσεις στο demo
        {hot ? <Badge tone="accent">Ζεστό lead</Badge> : null}
      </p>
      <ol className="space-y-2">
        {[...chat].reverse().map((m) => (
          <li key={m.id} className="rounded-lg border border-ink-800 p-3 text-sm">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <Badge tone={HOT_ASSISTANT_INTENTS.includes(m.intent) ? "accent" : m.intent === "not_interested" ? "danger" : "neutral"}>
                {DEMO_ASSISTANT_INTENT_LABELS[m.intent]}
              </Badge>
              <span className="text-xs text-ink-500">{formatDateTimeEl(m.created_at)}</span>
            </div>
            <p className="text-ink-100">«{m.question}»</p>
            <p className="mt-1.5 border-l-2 border-ai-line pl-2.5 text-xs leading-relaxed text-ink-400">
              <span className="text-ai">AI:</span> {m.answer}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
