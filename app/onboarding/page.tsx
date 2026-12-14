import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getMemberships, requireUser } from "@/lib/auth/workspace";

import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Ξεκίνημα" };

export default async function OnboardingPage() {
  const { user } = await requireUser();
  const memberships = await getMemberships();
  if (memberships.length > 0) redirect("/");

  const defaultSender = (user.email ?? "").split("@")[0] ?? "";

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-accent">Βήμα 1 από 1</p>
        <h1 className="font-display text-3xl font-semibold text-ink-100">Δημιούργησε το workspace σου</h1>
        <p className="mb-8 mt-2 text-sm text-ink-400">
          Όλα τα leads, τα demos και οι πελάτες ανήκουν σε ένα workspace. Αργότερα μπορείς να προσθέσεις συνεργάτες.
        </p>
        <OnboardingForm defaultSender={defaultSender} />
      </div>
    </main>
  );
}
