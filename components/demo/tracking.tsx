"use client";

import { useEffect, type ReactNode } from "react";

import type { DemoEventType } from "@/types/domain";

export function sendDemoEvent(slug: string, type: DemoEventType): void {
  const body = JSON.stringify({ slug, type });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/demo-events",
        new Blob([body], { type: "application/json" }),
      );
      return;
    }
  } catch {
    // πέφτουμε στο fetch
  }
  void fetch("/api/demo-events", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
    keepalive: true,
  });
}

/** Link που καταγράφει κλικ CTA (μόνο όταν υπάρχει slug, δηλ. στη δημόσια σελίδα). */
export function TrackedLink({
  href,
  slug,
  event,
  external,
  className,
  style,
  children,
  ariaLabel,
}: {
  href: string;
  slug: string | null;
  event: DemoEventType | null;
  external?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <a
      href={href}
      className={className}
      style={style}
      aria-label={ariaLabel}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      onClick={() => {
        if (slug && event) sendDemoEvent(slug, event);
      }}
    >
      {children}
    </a>
  );
}

/** Καταγράφει μία προβολή ανά session (ο server απορρίπτει επιπλέον διπλότυπα). */
export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `m2s_view_${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // private mode: συνεχίζουμε
    }
    sendDemoEvent(slug, "view");
  }, [slug]);
  return null;
}
