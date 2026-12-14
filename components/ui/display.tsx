import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "info";

const BADGE_TONES: Record<Tone, string> = {
  neutral: "bg-ink-800 text-ink-300 border-ink-700",
  accent: "bg-accent/12 text-accent border-accent/30",
  ok: "bg-ok/10 text-ok border-ok/25",
  warn: "bg-warn/10 text-warn border-warn/25",
  danger: "bg-danger/10 text-danger border-danger/25",
  info: "bg-info/10 text-info border-info/25",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-lg border border-ink-700 bg-ink-900", className)}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-ink-800 pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-accent">{eyebrow}</p> : null}
        <h1 className="font-wide text-2xl font-extrabold leading-tight text-ink-100 md:text-3xl">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-relaxed text-ink-400">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">{children}</h2>
      {aside}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-ink-700 px-6 py-14 text-center">
      <p className="font-display text-xl text-ink-200">{title}</p>
      {description ? <p className="mt-2 max-w-md text-sm text-ink-400">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** Οπτική ένδειξη score 0–100 με χρωματική κλίμακα. */
export function ScorePill({ score, title }: { score: number; title?: string }) {
  const tone = score >= 70 ? "text-ink-950 bg-accent" : score >= 45 ? "text-ink-950 bg-warn" : "text-ink-200 bg-ink-700";
  return (
    <span
      title={title}
      className={cn("tabular inline-flex h-6 min-w-9 items-center justify-center rounded px-1.5 font-mono text-xs font-semibold", tone)}
    >
      {score}
    </span>
  );
}
