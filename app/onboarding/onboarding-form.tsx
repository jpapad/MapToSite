"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";

import { createWorkspaceAction, type OnboardingState } from "./actions";

export function OnboardingForm({ defaultSender }: { defaultSender: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(createWorkspaceAction, {});
  return (
    <form action={action} className="flex flex-col gap-5">
      <Field label="Όνομα studio / επιχείρησης" htmlFor="name" hint="Π.χ. «Papadopoulos Web Studio»">
        <Input id="name" name="name" required minLength={2} maxLength={120} autoFocus />
      </Field>
      <Field label="Όνομα αποστολέα στα μηνύματα" htmlFor="senderName" hint="Εμφανίζεται ως {{sender_name}} στα outreach templates">
        <Input id="senderName" name="senderName" defaultValue={defaultSender} maxLength={120} />
      </Field>
      <Field label="Προεπιλεγμένη μηνιαία συνδρομή (€)" htmlFor="monthlyPrice">
        <Input id="monthlyPrice" name="monthlyPrice" type="number" min={0} step="1" defaultValue={29} />
      </Field>
      <FormMessage>{state.error}</FormMessage>
      <Button type="submit" size="lg" loading={pending}>
        Δημιουργία workspace
      </Button>
    </form>
  );
}
