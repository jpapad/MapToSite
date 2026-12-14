"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

import { magicLinkAction, signInAction, signUpAction, type AuthFormState } from "./actions";

type Mode = "signin" | "signup" | "magic";

const MODES: Array<{ key: Mode; label: string }> = [
  { key: "signin", label: "Σύνδεση" },
  { key: "signup", label: "Εγγραφή" },
  { key: "magic", label: "Σύνδεσμος email" },
];

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [signInState, signIn, signingIn] = useActionState<AuthFormState, FormData>(signInAction, {});
  const [signUpState, signUp, signingUp] = useActionState<AuthFormState, FormData>(signUpAction, {});
  const [magicState, magic, sendingMagic] = useActionState<AuthFormState, FormData>(magicLinkAction, {});

  const state = mode === "signin" ? signInState : mode === "signup" ? signUpState : magicState;
  const action = mode === "signin" ? signIn : mode === "signup" ? signUp : magic;
  const pending = signingIn || signingUp || sendingMagic;

  return (
    <div className="w-full">
      <div className="mb-6 grid grid-cols-3 rounded-md border border-ink-700 bg-ink-900 p-1 text-sm">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMode(m.key)}
            className={cn(
              "rounded px-2 py-1.5 transition-colors",
              mode === m.key ? "bg-ink-700 text-ink-100" : "text-ink-400 hover:text-ink-200",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.gr" />
        </Field>
        {mode !== "magic" ? (
          <Field label="Κωδικός" htmlFor="password" hint={mode === "signup" ? "Τουλάχιστον 8 χαρακτήρες" : undefined}>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
            />
          </Field>
        ) : null}

        <FormMessage>{state.error ?? (!state.message ? initialError : undefined)}</FormMessage>
        <FormMessage tone="success">{state.message}</FormMessage>

        <Button type="submit" size="lg" loading={pending} className="mt-2 w-full">
          {mode === "signin" ? "Σύνδεση" : mode === "signup" ? "Δημιουργία λογαριασμού" : "Αποστολή συνδέσμου"}
        </Button>
      </form>
    </div>
  );
}
