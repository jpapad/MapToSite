"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormMessage, Textarea } from "@/components/ui/form";
import { formatEuro, type Workspace } from "@/types/domain";

import { updateAssistantSettingsAction } from "./actions";

const NOTES_EXAMPLE = `π.χ.
Πακέτο Βασικό: ιστοσελίδα μίας σελίδας, φιλοξενία, SSL, domain .gr, μικρές αλλαγές κάθε μήνα.
Χωρίς δέσμευση, ακύρωση οποτεδήποτε.
Παράδοση σε 3–5 εργάσιμες μετά την έγκριση.
Το domain είναι στο όνομα του πελάτη.`;

export function AssistantSettingsForm({ workspace, canEdit }: { workspace: Workspace; canEdit: boolean }) {
  const migrated = workspace.assistant_enabled !== undefined;
  const [assistantEnabled, setAssistantEnabled] = useState(workspace.assistant_enabled ?? false);
  const [replyEnabled, setReplyEnabled] = useState(workspace.reply_assistant_enabled ?? true);
  const [notes, setNotes] = useState(workspace.assistant_notes ?? "");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next?: { assistantEnabled?: boolean; replyEnabled?: boolean }) {
    const payload = {
      assistantEnabled: next?.assistantEnabled ?? assistantEnabled,
      replyAssistantEnabled: next?.replyEnabled ?? replyEnabled,
      assistantNotes: notes.trim() || null,
    };
    startTransition(async () => {
      const result = await updateAssistantSettingsAction(payload);
      setMessage(result.ok ? { tone: "success", text: result.message ?? "Αποθηκεύτηκε." } : { tone: "error", text: result.error });
    });
  }

  if (!migrated) {
    return (
      <FormMessage tone="error">
        Για να ενεργοποιηθούν οι βοηθοί AI, τρέξε το <code>supabase/migrations/005_ai_assistant.sql</code> στον SQL Editor του Supabase.
      </FormMessage>
    );
  }

  return (
    <div className="space-y-5">
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}

      <Toggle
        checked={assistantEnabled}
        disabled={!canEdit || pending}
        onChange={(v) => {
          setAssistantEnabled(v);
          save({ assistantEnabled: v });
        }}
        title="Βοηθός AI στα demos"
        description="Κουμπί «Ερωτήσεις;» στη δημόσια σελίδα του demo. Απαντά στον ιδιοκτήτη για κόστος, τι περιλαμβάνει και αλλαγές, μόνο με τα στοιχεία που γράφεις εδώ. Οι ερωτήσεις εμφανίζονται στο lead και οι «ζεστές» (τιμή, τηλεφώνημα) το βάζουν στα follow-ups της ημέρας."
      />
      <Toggle
        checked={replyEnabled}
        disabled={!canEdit || pending}
        onChange={(v) => {
          setReplyEnabled(v);
          save({ replyEnabled: v });
        }}
        title="Βοηθός απαντήσεων στο Pipeline"
        description="Στο lead: επικολλάς την απάντηση του πελάτη και παίρνεις πρόταση απάντησης, επόμενο στάδιο και follow-up. Τίποτα δεν στέλνεται αυτόματα."
      />

      <Field
        label="Τι να ξέρει ο βοηθός"
        hint={`Πακέτα, τι περιλαμβάνεται, χρόνοι, όροι. Οι τιμές ${formatEuro(Number(workspace.default_monthly_price))}/μήνα και setup ${formatEuro(Number(workspace.default_setup_fee))} έρχονται από τις ρυθμίσεις πιο πάνω. Ό,τι δεν γράφεις εδώ, ο βοηθός απαντά ότι θα το επιβεβαιώσεις εσύ.`}
      >
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={7} maxLength={4000} placeholder={NOTES_EXAMPLE} disabled={!canEdit} />
      </Field>
      {canEdit ? (
        <Button type="button" onClick={() => save()} loading={pending}>
          Αποθήκευση σημειώσεων
        </Button>
      ) : null}
    </div>
  );
}

function Toggle({
  checked,
  disabled,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  title: string;
  description: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-4 rounded-xl border border-ink-800 bg-ink-950 p-4">
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-ink-700 transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50 peer-disabled:opacity-50" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
      </span>
      <span>
        <span className="block text-sm font-semibold text-ink-100">{title}</span>
        <span className="mt-1 block text-xs leading-relaxed text-ink-400">{description}</span>
      </span>
    </label>
  );
}
