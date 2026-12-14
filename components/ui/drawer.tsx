"use client";

import { useEffect, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button aria-label="Κλείσιμο" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className={cn("relative flex h-full w-full flex-col border-l border-ink-700 bg-ink-900 shadow-2xl", width)}>
        <header className="flex items-start justify-between gap-4 border-b border-ink-800 px-6 py-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-semibold text-ink-100">{title}</h2>
            {subtitle ? <div className="mt-1 text-sm text-ink-400">{subtitle}</div> : null}
          </div>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100" aria-label="Κλείσιμο">
            ✕
          </button>
        </header>
        <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <footer className="border-t border-ink-800 px-6 py-4">{footer}</footer> : null}
      </aside>
    </div>
  );
}
