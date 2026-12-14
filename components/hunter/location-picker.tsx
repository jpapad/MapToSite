"use client";

import { useEffect, useId, useRef, useState } from "react";

import { resolveLocationAction, suggestLocationsAction, type ResolvedLocationData } from "@/app/(studio)/hunter/actions";
import type { LocationSuggestion } from "@/lib/providers/places-locations";
import { cn } from "@/lib/utils";

/**
 * Τοποθεσία με αυτόματη συμπλήρωση Google (πόλεις, χωριά, δήμοι, γειτονιές).
 * Με επιλογή από τη λίστα παίρνουμε και τα όρια της περιοχής· αλλιώς το κείμενο
 * χρησιμοποιείται όπως είναι (λιγότερο ακριβές).
 */

export interface LocationValue {
  label: string;
  resolved: ResolvedLocationData | null;
}

function newToken(): string {
  return crypto.randomUUID();
}

export function LocationPicker({ value, onChange }: { value: LocationValue; onChange: (v: LocationValue) => void }) {
  const id = useId();
  const listId = `${id}-list`;
  const tokenRef = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = value.label;
  const needsLookup = !value.resolved && query.trim().length >= 2;

  // Αυτόματη συμπλήρωση με καθυστέρηση 250ms.
  useEffect(() => {
    if (!needsLookup) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      tokenRef.current ??= newToken();
      const res = await suggestLocationsAction({ input: query.trim(), sessionToken: tokenRef.current });
      if (cancelled) return;
      if (res.ok) {
        setSuggestions(res.data);
        setError(null);
      } else {
        setError(res.error);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, needsLookup]);

  async function choose(s: LocationSuggestion) {
    const label = s.secondary && s.secondary !== "Ελλάδα" ? `${s.main}, ${s.secondary.replace(/, Ελλάδα$/, "")}` : s.main;
    setOpen(false);
    if (!s.placeId) {
      onChange({ label, resolved: null });
      return;
    }
    setLoading(true);
    const res = await resolveLocationAction({ placeId: s.placeId, sessionToken: tokenRef.current ?? newToken(), label });
    tokenRef.current = null; // τέλος συνεδρίας αυτόματης συμπλήρωσης
    setLoading(false);
    if (res.ok) onChange({ label, resolved: res.data });
    else {
      setError(res.error);
      onChange({ label, resolved: null });
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(suggestions.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && open && suggestions[active]) {
      e.preventDefault();
      void choose(suggestions[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && !value.resolved && suggestions.length > 0 && query.trim().length >= 2;

  return (
    <div className="relative">
      <div className="relative">
        <input
          id="city"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          required
          minLength={2}
          value={query}
          placeholder="Πόλη, χωριό ή γειτονιά"
          onChange={(e) => {
            onChange({ label: e.target.value, resolved: null });
            if (e.target.value.trim().length < 2) setSuggestions([]);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className={cn(
            "h-10 w-full rounded-md border bg-ink-950 pl-3 pr-9 text-sm text-ink-100 placeholder:text-ink-500 focus:border-accent focus:outline-none",
            value.resolved ? "border-accent/50" : "border-ink-700",
          )}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true">
          {loading ? (
            <span className="block size-3.5 animate-spin rounded-full border-2 border-ink-500 border-t-accent" />
          ) : value.resolved ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 5 5L20 7" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
            </svg>
          )}
        </span>
      </div>

      {showList ? (
        <div id={listId} role="listbox" className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 rounded-lg border border-ink-700 bg-ink-900 p-1 shadow-2xl shadow-black/50">
          {suggestions.map((s, i) => (
            <button
              key={`${s.placeId ?? s.main}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => void choose(s)}
              className={cn("flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left", i === active ? "bg-ink-800" : "")}
            >
              <span className="text-sm text-ink-100">{s.main}</span>
              {s.secondary ? <span className="text-xs text-ink-400">{s.secondary}</span> : null}
            </button>
          ))}
          <p className="px-2.5 pb-1 pt-1.5 text-[10px] text-ink-500">Προτάσεις από Google</p>
        </div>
      ) : null}
      {error ? <p className="mt-1 text-xs text-warn">{error}</p> : null}
    </div>
  );
}
