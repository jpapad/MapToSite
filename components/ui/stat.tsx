import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Stat tile: label (sentence case) · τιμή · προαιρετικό πλαίσιο.
 * Οι τιμές φορούν πάντα text inks, ποτέ χρώμα σειράς.
 */
export function StatTile({
  label,
  value,
  context,
  href,
  emphasis = false,
}: {
  label: string;
  value: ReactNode;
  context?: ReactNode;
  href?: string;
  emphasis?: boolean;
}) {
  const body = (
    <>
      <p className="text-[13px] text-ink-400">{label}</p>
      <p className={cn("tabular mt-2 font-wide font-extrabold leading-none text-ink-100", emphasis ? "text-[40px]" : "text-[30px]")}>{value}</p>
      {context ? <p className="mt-2 text-xs text-ink-400">{context}</p> : null}
    </>
  );
  const cls = "block h-full rounded-[22px] border border-ink-800 bg-ink-900 p-5";
  return href ? (
    <a href={href} className={cn(cls, "transition-colors hover:border-ink-500")}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</div>;
}

/** Meter: γέμισμα στο accent, track = πιο ανοιχτό βήμα της ίδιας απόχρωσης. */
export function Meter({ value, max, label, className }: { value: number; max: number; label: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      title={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-accent/15", className)}
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Meter list: όνομα · μπάρα · αριθμός ανά γραμμή, μπάρες ευθυγραμμισμένες, μία απόχρωση. */
export function MeterList({
  rows,
  formatValue = (n) => String(n),
}: {
  rows: Array<{ key: string; label: string; value: number; href?: string; sub?: string }>;
  formatValue?: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const pct = (r.value / max) * 100;
        const inner = (
          <div className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-ink-300">{r.label}</span>
            <span className="relative h-2 rounded-full bg-accent/12">
              {r.value > 0 ? <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `max(${pct}%, 6px)` }} /> : null}
            </span>
            <span className="tabular w-16 text-right text-ink-100">
              {formatValue(r.value)}
              {r.sub ? <span className="block text-[11px] text-ink-500">{r.sub}</span> : null}
            </span>
          </div>
        );
        return (
          <li key={r.key} title={`${r.label}: ${formatValue(r.value)}`}>
            {r.href ? (
              <a href={r.href} className="block rounded px-1 py-0.5 hover:bg-ink-800">
                {inner}
              </a>
            ) : (
              <div className="px-1 py-0.5">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
