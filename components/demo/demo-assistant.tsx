"use client";

import { useRef, useState, type FormEvent } from "react";

import { shortName } from "@/lib/data/overview";

/**
 * Βοηθός AI στο δημόσιο demo: ο ιδιοκτήτης ρωτά για κόστος, αλλαγές, επόμενα βήματα.
 * Οι απαντήσεις έρχονται από /api/demo-assistant (μόνο με τα στοιχεία των Ρυθμίσεων).
 */

interface Turn {
  role: "visitor" | "assistant";
  text: string;
}

const QUICK_QUESTIONS = ["Πόσο κοστίζει;", "Τι περιλαμβάνει;", "Μπορώ να κάνω αλλαγές;", "Πώς προχωράμε;"];
const SESSION_KEY = "m2s-assistant-session";

function sessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export function DemoAssistant({
  slug,
  businessName,
  accent,
  onAccent,
  defaultOpen = false,
}: {
  slug: string;
  businessName: string;
  accent: string;
  onAccent: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<string | null>(null);

  const scrollDown = () => requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }));

  async function ask(question: string) {
    const q = question.trim().slice(0, 600);
    if (!q || busy) return;
    sessionRef.current ??= sessionId();
    const history = turns.slice(-8);
    setTurns((t) => [...t, { role: "visitor", text: q }]);
    setInput("");
    setBusy(true);
    scrollDown();
    let answer = "Κάτι πήγε στραβά. Δοκιμάστε ξανά σε λίγο ή απαντήστε στο μήνυμα που λάβατε.";
    try {
      const res = await fetch("/api/demo-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, sessionId: sessionRef.current, question: q, history }),
      });
      if (res.ok) {
        const data = (await res.json()) as { answer?: string };
        if (data.answer) answer = data.answer;
      }
    } catch {
      // κρατάμε το μήνυμα σφάλματος
    }
    setTurns((t) => [...t, { role: "assistant", text: answer }]);
    setBusy(false);
    scrollDown();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(input);
  }

  const greeting = `Γεια σας! Αυτή είναι μια πρόταση ιστοσελίδας για «${shortName(businessName, 48)}». Είμαι βοηθός AI: ρωτήστε με ό,τι θέλετε για κόστος, τι περιλαμβάνει ή αλλαγές.`;

  return (
    <div className="fixed bottom-24 right-4 z-50 flex flex-col items-end gap-3 font-[system-ui] sm:bottom-6 sm:right-6" style={{ ["--a" as string]: accent }}>
      {open ? (
        <section
          role="dialog"
          aria-label="Βοηθός AI"
          className="flex h-[min(560px,calc(100dvh-140px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-900 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)]"
        >
          <header className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: "#111" }}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold" style={{ background: accent, color: onAccent }} aria-hidden>
              AI
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Ερωτήσεις για την ιστοσελίδα;</p>
              <p className="text-[11px] text-white/60">Βοηθός AI · απαντά για την πρόταση</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Κλείσιμο">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-neutral-50 px-4 py-4 text-[14px] leading-relaxed" aria-live="polite">
            <Bubble role="assistant" text={greeting} accent={accent} onAccent={onAccent} />
            {turns.map((t, i) => (
              <Bubble key={i} role={t.role} text={t.text} accent={accent} onAccent={onAccent} />
            ))}
            {busy ? (
              <div className="flex w-16 items-center justify-center gap-1 rounded-2xl rounded-bl-md bg-white px-3 py-3 shadow-sm" aria-label="Γράφει…">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${d * 120}ms` }} />
                ))}
              </div>
            ) : null}
            {turns.length === 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void ask(q)}
                    className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-[13px] font-medium hover:border-neutral-900"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <form onSubmit={submit} className="flex items-end gap-2 border-t border-neutral-200 bg-white p-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              rows={1}
              maxLength={600}
              placeholder="Γράψτε την ερώτησή σας…"
              aria-label="Ερώτηση"
              className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"
              style={{ background: accent, color: onAccent }}
              aria-label="Αποστολή"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
          <p className="bg-white px-4 pb-2 text-[10.5px] text-neutral-500">Μιλάτε με βοηθό AI. Οι απαντήσεις μπορεί να χρειάζονται επιβεβαίωση.</p>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-14 items-center gap-2 rounded-full pl-4 pr-5 text-[15px] font-semibold shadow-[0_15px_40px_-10px_rgba(0,0,0,0.5)] transition-transform hover:scale-[1.03]"
        style={{ background: accent, color: onAccent }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        {open ? "Κλείσιμο" : "Ερωτήσεις;"}
      </button>
    </div>
  );
}

function Bubble({ role, text, accent, onAccent }: Turn & { accent: string; onAccent: string }) {
  const mine = role === "visitor";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <p
        className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 ${mine ? "rounded-br-md" : "rounded-bl-md bg-white shadow-sm"}`}
        style={mine ? { background: accent, color: onAccent } : undefined}
      >
        {text}
      </p>
    </div>
  );
}
