"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Γενικός editor λίστας: προσθήκη, αφαίρεση, μετακίνηση. */
export function ListEditor<T>({
  items,
  onChange,
  renderItem,
  createItem,
  max,
  addLabel = "Προσθήκη",
  itemLabel,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  renderItem: (item: T, update: (next: T) => void, index: number) => ReactNode;
  createItem: () => T;
  max: number;
  addLabel?: string;
  itemLabel?: (item: T, index: number) => string;
}) {
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={index} className="rounded-md border border-ink-700 bg-ink-950/40 p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[11px] uppercase tracking-[0.1em] text-ink-500">
              {String(index + 1).padStart(2, "0")} {itemLabel ? `· ${itemLabel(item, index)}` : ""}
            </span>
            <div className="flex items-center gap-1">
              <button type="button" className="rounded px-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100 disabled:opacity-30" onClick={() => move(index, index - 1)} disabled={index === 0} aria-label="Μετακίνηση πάνω">
                ↑
              </button>
              <button type="button" className="rounded px-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100 disabled:opacity-30" onClick={() => move(index, index + 1)} disabled={index === items.length - 1} aria-label="Μετακίνηση κάτω">
                ↓
              </button>
              <button type="button" className="rounded px-1.5 text-danger/80 hover:bg-danger/10 hover:text-danger" onClick={() => onChange(items.filter((_, i) => i !== index))} aria-label="Διαγραφή">
                ✕
              </button>
            </div>
          </div>
          <div className="space-y-3">
            {renderItem(
              item,
              (next) => onChange(items.map((it, i) => (i === index ? next : it))),
              index,
            )}
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, createItem()])} disabled={items.length >= max}>
        + {addLabel} {items.length >= max ? `(μέγ. ${max})` : ""}
      </Button>
    </div>
  );
}
