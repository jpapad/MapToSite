"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { generateDemoAction } from "@/app/(studio)/demos/[leadId]/actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Select } from "@/components/ui/form";
import { PRESET_KEYS, PRESET_LABELS, type PresetKey } from "@/types/domain";

export function GenerateDemoPanel({ leadId, defaultPreset, aiEnabled }: { leadId: string; defaultPreset: PresetKey; aiEnabled: boolean }) {
  const router = useRouter();
  const [preset, setPreset] = useState<PresetKey>(defaultPreset);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"mock" | "ai" | null>(null);

  function generate(useAI: boolean) {
    setError(null);
    setMode(useAI ? "ai" : "mock");
    startTransition(async () => {
      const result = await generateDemoAction({ leadId, presetKey: preset, useAI });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="max-w-lg space-y-5 rounded-lg border border-ink-700 bg-ink-900 p-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-ink-100">Δημιουργία demo</h2>
        <p className="mt-1 text-sm text-ink-400">
          Το demo φτιάχνεται από τα στοιχεία και τις κριτικές της επιχείρησης. Μπορείς να το επεξεργαστείς πλήρως πριν το δημοσιεύσεις.
        </p>
      </div>
      <Field label="Preset κλάδου">
        <Select value={preset} onChange={(e) => setPreset(e.target.value as PresetKey)}>
          {PRESET_KEYS.map((k) => (
            <option key={k} value={k}>
              {PRESET_LABELS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <FormMessage>{error}</FormMessage>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => generate(false)} loading={pending && mode === "mock"} disabled={pending}>
          Δημιουργία demo
        </Button>
        {aiEnabled ? (
          <Button variant="outline" onClick={() => generate(true)} loading={pending && mode === "ai"} disabled={pending}>
            ✦ Δημιουργία με AI
          </Button>
        ) : null}
      </div>
      {!aiEnabled ? (
        <p className="text-xs text-ink-500">Για κείμενα από AI όρισε AI_PROVIDER=anthropic στο .env.local.</p>
      ) : null}
    </div>
  );
}
