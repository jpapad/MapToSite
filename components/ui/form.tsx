import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Οι προεπιλογές πλάτους/ύψους (w-full, h-10) αφαιρούνται όταν το className δίνει δικές του.
 * Χωρίς αυτό, στο Tailwind v4 π.χ. το w-full κερδίζει το w-52 και τα φίλτρα πιάνουν όλη τη γραμμή.
 */
function fieldClass(base: string, className?: string): string {
  const own = (className ?? "").split(/\s+/).filter((t) => t && !t.includes(":"));
  const overridden = (prefix: string) => own.some((t) => t.startsWith(prefix));
  const kept = base
    .split(/\s+/)
    .filter((t) => !(t.startsWith("w-") && overridden("w-")) && !(t.startsWith("h-") && overridden("h-")));
  return cn(kept.join(" "), className);
}

const FIELD =
  "w-full rounded-md border border-ink-700 bg-ink-900 px-3 text-sm text-ink-100 placeholder:text-ink-500 " +
  "transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40 disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={fieldClass(`${FIELD} h-10`, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={fieldClass(`${FIELD} min-h-24 py-2 leading-relaxed`, className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={fieldClass(`${FIELD} h-10 appearance-none bg-[length:12px] pr-8`, className)} {...props}>
      {children}
    </select>
  );
}

export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      className={cn("h-4 w-4 cursor-pointer rounded border-ink-600 bg-ink-900 accent-[var(--color-accent)]", className)}
      {...props}
    />
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | string[] | null;
  children: ReactNode;
  className?: string;
}) {
  const message = Array.isArray(error) ? error[0] : error;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium uppercase tracking-[0.08em] text-ink-400">
        {label}
      </label>
      {children}
      {message ? (
        <p className="text-xs text-danger">{message}</p>
      ) : hint ? (
        <p className="text-xs text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormMessage({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  if (!children) return null;
  const tones = {
    error: "border-danger/30 bg-danger/10 text-danger",
    success: "border-ok/30 bg-ok/10 text-ok",
    info: "border-info/30 bg-info/10 text-info",
  };
  return (
    <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-md border px-3 py-2 text-sm", tones[tone])}>
      {children}
    </p>
  );
}
