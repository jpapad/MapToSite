"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { signOutAction } from "@/app/login/actions";
import { switchWorkspaceAction } from "@/app/(studio)/actions";
import { cn } from "@/lib/utils";

type IconName = "overview" | "hunter" | "pipeline" | "demos" | "clients" | "settings";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
  /** Ο αριθμός ζητά ενέργεια σήμερα (πορτοκαλί) ή είναι απλή ένδειξη (γκρι). */
  badgeUrgent?: boolean;
  badgeTitle?: string;
}

const ICON_PATHS: Record<IconName, ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="2" />
      <rect x="14" y="3" width="7" height="5" rx="2" />
      <rect x="14" y="12" width="7" height="9" rx="2" />
      <rect x="3" y="16" width="7" height="5" rx="2" />
    </>
  ),
  hunter: (
    <>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  pipeline: (
    <>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="6" rx="1.5" />
    </>
  ),
  demos: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8" />
    </>
  ),
  clients: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c1.7.6 2.7 2.2 3 5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
};

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-accent text-ink-950", className)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
      </svg>
    </span>
  );
}

export function Sidebar({
  workspaceName,
  workspaceId,
  workspaces,
  userEmail,
  followupsDue,
  newRequests,
}: {
  workspaceName: string;
  workspaceId: string;
  workspaces: Array<{ id: string; name: string }>;
  userEmail: string;
  followupsDue: number;
  newRequests: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const items: NavItem[] = [
    { href: "/", label: "Επισκόπηση", icon: "overview" },
    { href: "/hunter", label: "Lead Hunter", icon: "hunter" },
    { href: "/pipeline", label: "Pipeline", icon: "pipeline", badge: followupsDue, badgeUrgent: true, badgeTitle: "Follow-ups σήμερα" },
    { href: "/demos", label: "Demos", icon: "demos", badge: newRequests, badgeTitle: "Νέα αιτήματα αλλαγών" },
    { href: "/clients", label: "Πελάτες", icon: "clients" },
    { href: "/settings", label: "Ρυθμίσεις", icon: "settings" },
  ];

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpen(false)}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(
            "group flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm transition-colors",
            isActive(item.href)
              ? "bg-accent/10 font-semibold text-accent-soft shadow-[inset_2px_0_0_var(--color-accent)]"
              : "text-ink-400 hover:bg-ink-850 hover:text-ink-100",
          )}
        >
          <NavIcon name={item.icon} />
          <span className="flex-1">{item.label}</span>
          {item.badge ? (
            <span
              title={item.badgeTitle}
              className={cn(
                "tabular flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                item.badgeUrgent ? "bg-accent text-ink-950" : "bg-ink-700 text-ink-100",
              )}
            >
              {item.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-ink-800 pt-4">
      {workspaces.length > 1 ? (
        <form action={switchWorkspaceAction} className="flex gap-2">
          <select
            name="workspaceId"
            defaultValue={workspaceId}
            className="h-8 flex-1 rounded border border-ink-700 bg-ink-900 px-2 text-xs text-ink-200"
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            aria-label="Αλλαγή workspace"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </form>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-ink-500" title={userEmail}>
          {userEmail}
        </span>
        <form action={signOutAction}>
          <button className="text-xs text-ink-400 hover:text-ink-100" type="submit">
            Έξοδος
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-ink-800 bg-ink-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="size-7" />
          <span className="font-wide text-sm font-extrabold">MAPTOSITE</span>
        </Link>
        <button onClick={() => setOpen((v) => !v)} className="rounded border border-ink-700 px-3 py-1 text-sm text-ink-200" aria-expanded={open}>
          {open ? "Κλείσιμο" : "Μενού"}
        </button>
      </div>
      {open ? (
        <div className="fixed inset-x-0 top-[53px] z-40 flex max-h-[calc(100vh-53px)] flex-col gap-4 overflow-y-auto border-b border-ink-800 bg-ink-950 p-4 lg:hidden">
          {nav}
          {footer}
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r border-ink-800 bg-ink-950 px-3 py-6 lg:flex">
        <Link href="/" className="flex items-center gap-3 px-2">
          <BrandMark />
          <span className="min-w-0">
            <span className="block font-wide text-[13px] font-extrabold">MAPTOSITE</span>
            <span className="block truncate text-xs text-ink-400" title={workspaceName}>
              {workspaceName}
            </span>
          </span>
        </Link>
        {nav}
        <div className="px-3">{footer}</div>
      </aside>
    </>
  );
}
