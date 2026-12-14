"use client";

import { useId, useMemo, useRef, useState } from "react";

import { PLACE_TYPES, type PlaceTypeInfo } from "@/lib/data/place-types";
import { cn } from "@/lib/utils";

/**
 * Επιλογή κατηγορίας Google Places με αναζήτηση (361 τύποι σε ομάδες).
 * Αν ο χρήστης δεν διαλέξει κατηγορία, το κείμενο χρησιμοποιείται ως ελεύθερη αναζήτηση.
 */

export interface CategoryValue {
  keyword: string;
  placeType: string | null;
}

function norm(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ");
}

const INDEX = PLACE_TYPES.map((t) => ({ t, hay: norm(`${t.label} ${t.groupLabel} ${t.id.replace(/_/g, " ")}`) }));

export function CategoryPicker({ value, onChange }: { value: CategoryValue; onChange: (v: CategoryValue) => void }) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const query = value.keyword;
  const results = useMemo(() => {
    const q = norm(query.trim());
    if (value.placeType) return [];
    const words = q.split(/\s+/).filter(Boolean);
    const matched = words.length ? INDEX.filter((x) => words.every((w) => x.hay.includes(w))) : INDEX;
    // Πρώτα όσα ξεκινούν με το κείμενο
    return matched
      .map((x) => x.t)
      .sort((a, b) => Number(norm(b.label).startsWith(q)) - Number(norm(a.label).startsWith(q)))
      .slice(0, 60);
  }, [query, value.placeType]);

  // Ομαδοποίηση για εμφάνιση
  const grouped = useMemo(() => {
    const m = new Map<string, PlaceTypeInfo[]>();
    for (const t of results) {
      const arr = m.get(t.groupLabel) ?? [];
      arr.push(t);
      m.set(t.groupLabel, arr);
    }
    return [...m.entries()];
  }, [results]);
  const flat = grouped.flatMap(([, items]) => items);

  function choose(t: PlaceTypeInfo) {
    onChange({ keyword: t.label, placeType: t.id });
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(flat.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && open && flat[active]) {
      e.preventDefault();
      choose(flat[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const selected = value.placeType ? PLACE_TYPES.find((t) => t.id === value.placeType) : null;

  return (
    <div className="relative">
      {selected ? (
        <div className="flex h-10 items-center gap-2 rounded-md border border-accent/50 bg-accent/10 pl-3 pr-1 text-sm">
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold text-ink-100">{selected.label}</span>
            <span className="ml-2 text-xs text-ink-400">{selected.groupLabel}</span>
          </span>
          <button
            type="button"
            aria-label="Αλλαγή κατηγορίας"
            onClick={() => {
              onChange({ keyword: "", placeType: null });
              setActive(0);
              setOpen(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            className="flex size-8 items-center justify-center rounded text-ink-300 hover:bg-ink-800 hover:text-ink-100"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      ) : (
        <input
          ref={inputRef}
          id="kw"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          placeholder="π.χ. Κομμωτήριο, Συνεργείο, Ταβέρνα…"
          onChange={(e) => {
            onChange({ keyword: e.target.value, placeType: null });
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className="h-10 w-full rounded-md border border-ink-700 bg-ink-950 px-3 text-sm text-ink-100 placeholder:text-ink-500 focus:border-accent focus:outline-none"
        />
      )}

      {open && !selected ? (
        <div id={listId} role="listbox" className="scroll-thin absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-80 overflow-y-auto rounded-lg border border-ink-700 bg-ink-900 p-1 shadow-2xl shadow-black/50">
          {query.trim().length >= 2 ? (
            <p className="px-2.5 py-2 text-xs text-ink-400">
              Enter χωρίς επιλογή: ελεύθερη αναζήτηση «{query.trim()}»
            </p>
          ) : null}
          {grouped.length === 0 ? <p className="px-2.5 py-2 text-sm text-ink-400">Καμία κατηγορία· θα γίνει ελεύθερη αναζήτηση.</p> : null}
          {grouped.map(([group, items]) => (
            <div key={group} role="group" aria-label={group}>
              <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{group}</p>
              {items.map((t) => {
                const idx = flat.indexOf(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="option"
                    aria-selected={idx === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => choose(t)}
                    className={cn("flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm", idx === active ? "bg-ink-800 text-ink-100" : "text-ink-200")}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
