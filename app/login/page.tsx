import type { Metadata } from "next";

import { safeNextPath } from "@/lib/actions";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Σύνδεση" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : undefined);
  const error = params.error === "confirm" ? "Ο σύνδεσμος έληξε ή δεν είναι έγκυρος. Δοκίμασε ξανά." : undefined;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-ink-800 bg-ink-900 p-12 lg:flex lg:flex-col lg:justify-between">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink-400">MapToSite Studio</p>
        <div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-ink-100">
            Από το Google Maps
            <br />
            σε <span className="text-accent">έτοιμο website</span>
            <br />
            μέσα σε λεπτά.
          </h1>
          <ul className="mt-10 space-y-3 text-sm text-ink-300">
            <li>— Βρες επιχειρήσεις χωρίς website με υψηλές κριτικές</li>
            <li>— Δημιούργησε εξατομικευμένο ελληνικό demo από τις κριτικές τους</li>
            <li>— Στείλε το σε WhatsApp, Viber ή email και παρακολούθησε τις προβολές</li>
            <li>— Μετέτρεψέ τους σε πελάτες με μηνιαία συνδρομή</li>
          </ul>
        </div>
        <p className="text-xs text-ink-500">Φτιαγμένο για freelancers & agencies στην Ελλάδα.</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-accent lg:hidden">MapToSite Studio</p>
          <h2 className="mb-1 font-display text-3xl font-semibold text-ink-100">Καλώς ήρθες</h2>
          <p className="mb-8 text-sm text-ink-400">Συνδέσου για να συνεχίσεις στο studio σου.</p>
          <LoginForm next={next} initialError={error} />
        </div>
      </section>
    </main>
  );
}
