"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import type { Workspace } from "@/types/domain";

import { updateWorkspaceSettingsAction } from "./actions";

export function SettingsForm({ workspace, canEdit }: { workspace: Workspace; canEdit: boolean }) {
  const [form, setForm] = useState({
    name: workspace.name,
    senderDisplayName: workspace.sender_display_name ?? "",
    defaultMonthlyPrice: String(workspace.default_monthly_price),
    defaultSetupFee: String(workspace.default_setup_fee),
    followupDays: String(workspace.followup_days),
    publicBaseUrl: workspace.public_base_url ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const num = (v: string) => Number(v.replace(",", "."));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await updateWorkspaceSettingsAction({
        name: form.name,
        senderDisplayName: form.senderDisplayName || null,
        defaultMonthlyPrice: num(form.defaultMonthlyPrice),
        defaultSetupFee: num(form.defaultSetupFee || "0"),
        followupDays: num(form.followupDays),
        publicBaseUrl: form.publicBaseUrl.trim() || null,
      });
      if (result.ok) {
        setErrors({});
        setMessage({ tone: "success", text: result.message ?? "Αποθηκεύτηκε." });
      } else {
        setErrors(result.fieldErrors ?? {});
        setMessage({ tone: "error", text: result.error });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Όνομα workspace" error={errors.name}>
          <Input value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Όνομα αποστολέα" hint="Εμφανίζεται ως {sender_name} στα μηνύματα" error={errors.senderDisplayName}>
          <Input value={form.senderDisplayName} onChange={set("senderDisplayName")} placeholder="π.χ. Γιάννης" />
        </Field>
        <Field label="Προεπιλεγμένη τιμή / μήνα (€)" error={errors.defaultMonthlyPrice}>
          <Input inputMode="decimal" value={form.defaultMonthlyPrice} onChange={set("defaultMonthlyPrice")} />
        </Field>
        <Field label="Προεπιλεγμένο setup fee (€)" error={errors.defaultSetupFee}>
          <Input inputMode="decimal" value={form.defaultSetupFee} onChange={set("defaultSetupFee")} />
        </Field>
        <Field label="Follow-up μετά από (ημέρες)" hint="Εργάσιμες· τα Σαββατοκύριακα παραλείπονται" error={errors.followupDays}>
          <Input type="number" min={1} max={60} value={form.followupDays} onChange={set("followupDays")} />
        </Field>
        <Field label="Δημόσιο base URL για demos" hint="Κενό = το domain της εφαρμογής" error={errors.publicBaseUrl}>
          <Input value={form.publicBaseUrl} onChange={set("publicBaseUrl")} placeholder="https://demos.example.gr" spellCheck={false} />
        </Field>
      </fieldset>
      {canEdit ? (
        <Button type="submit" loading={pending}>
          Αποθήκευση
        </Button>
      ) : (
        <p className="text-xs text-ink-500">Μόνο owner/admin μπορεί να αλλάξει τις ρυθμίσεις.</p>
      )}
    </form>
  );
}
