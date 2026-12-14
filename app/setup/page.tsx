import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Ρύθμιση" };

export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center p-6">
      <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-warn">Απαιτείται ρύθμιση</p>
      <h1 className="font-display text-4xl font-semibold text-ink-100">Σύνδεσε το Supabase</h1>
      <ol className="mt-8 list-decimal space-y-4 pl-5 text-sm leading-relaxed text-ink-300">
        <li>Δημιούργησε project στο Supabase και τρέξε τη migration <code className="text-accent">supabase/migrations/001_init.sql</code>.</li>
        <li>
          Αντίγραψε το <code className="text-accent">.env.example</code> σε <code className="text-accent">.env.local</code> και συμπλήρωσε{" "}
          <code>NEXT_PUBLIC_SUPABASE_URL</code> και <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
        </li>
        <li>Στο Supabase → Authentication → URL Configuration πρόσθεσε το <code>http://localhost:3000/auth/confirm</code> στα Redirect URLs.</li>
        <li>Κάνε επανεκκίνηση του <code>npm run dev</code>.</li>
      </ol>
    </main>
  );
}
