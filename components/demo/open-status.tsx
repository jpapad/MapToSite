"use client";

import { useSyncExternalStore } from "react";

import type { DemoHoursDay } from "@/types/domain";

/**
 * «Ανοιχτά τώρα» σε ώρα Ελλάδας. Υπολογίζεται μόνο στον browser (το server render
 * δεν ξέρει πότε θα το δει ο επισκέπτης), ανανεώνεται κάθε λεπτό.
 */

const DAY_NAMES = [
  "",
  "Δευτέρα",
  "Τρίτη",
  "Τετάρτη",
  "Πέμπτη",
  "Παρασκευή",
  "Σάββατο",
  "Κυριακή",
];
const WEEKDAY: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(id);
}
const minuteKey = () => Math.floor(Date.now() / 60_000);
const serverKey = () => null;

function athensNow(key: number): { isoDay: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Athens",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(key * 60_000));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    isoDay: WEEKDAY[get("weekday")] ?? 1,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const fmt = (hhmm: string) => (hhmm === "23:59" ? "24:00" : hhmm);

export interface OpenState {
  open: boolean;
  label: string;
  today: number;
}

export function computeOpenState(
  days: DemoHoursDay[],
  now: { isoDay: number; minutes: number },
): OpenState | null {
  if (!days.length) return null;
  const byDay = new Map(days.map((d) => [d.isoDay, d]));
  const today = byDay.get(now.isoDay);

  // Ωράρια που περνούν τα μεσάνυχτα από χθες (π.χ. 20:00–02:00)
  const yesterday = byDay.get(now.isoDay === 1 ? 7 : now.isoDay - 1);
  for (const r of yesterday?.isOpen ? yesterday.ranges : []) {
    const o = toMin(r.open);
    const c = toMin(r.close);
    if (c <= o && now.minutes < c)
      return {
        open: true,
        label: `Ανοιχτά τώρα · κλείνει ${fmt(r.close)}`,
        today: now.isoDay,
      };
  }
  for (const r of today?.isOpen ? today.ranges : []) {
    const o = toMin(r.open);
    let c = toMin(r.close);
    if (c <= o) c += 24 * 60;
    if (r.open === "00:00" && (r.close === "24:00" || r.close === "23:59"))
      return { open: true, label: "Ανοιχτά 24 ώρες", today: now.isoDay };
    if (now.minutes >= o && now.minutes < c)
      return {
        open: true,
        label: `Ανοιχτά τώρα · κλείνει ${fmt(r.close)}`,
        today: now.isoDay,
      };
  }
  // Επόμενο άνοιγμα
  for (let offset = 0; offset < 8; offset++) {
    const iso = ((now.isoDay - 1 + offset) % 7) + 1;
    const d = byDay.get(iso);
    if (!d?.isOpen) continue;
    const next = d.ranges
      .map((r) => r.open)
      .sort()
      .find((o) => offset > 0 || toMin(o) > now.minutes);
    if (!next) continue;
    const when =
      offset === 0 ? "" : offset === 1 ? "αύριο " : `${DAY_NAMES[iso]} `;
    return {
      open: false,
      label: `Κλειστά · ανοίγει ${when}${next}`,
      today: now.isoDay,
    };
  }
  return { open: false, label: "Κλειστά", today: now.isoDay };
}

function useOpenState(days: DemoHoursDay[]): OpenState | null {
  const key = useSyncExternalStore(subscribe, minuteKey, serverKey);
  return key === null ? null : computeOpenState(days, athensNow(key));
}

export function OpenBadge({
  days,
  className = "",
}: {
  days: DemoHoursDay[];
  className?: string;
}) {
  const state = useOpenState(days);
  if (!state) return null;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="relative flex h-2 w-2">
        {state.open ? (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        ) : null}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${state.open ? "bg-emerald-500" : "bg-rose-500"}`}
        />
      </span>
      {state.label}
    </span>
  );
}

export function HoursList({ days }: { days: DemoHoursDay[] }) {
  const state = useOpenState(days);
  return (
    <dl className="divide-y divide-[var(--demo-border)]">
      {days.map((d) => {
        const isToday = state?.today === d.isoDay;
        return (
          <div
            key={d.isoDay}
            className={`flex items-center justify-between gap-4 py-3 ${isToday ? "font-semibold" : ""}`}
          >
            <dt className="flex items-center gap-2">
              {d.label}
              {isToday ? (
                <span className="rounded-full bg-[color-mix(in_srgb,var(--demo-accent)_16%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--demo-accent)]">
                  Σήμερα
                </span>
              ) : null}
            </dt>
            <dd
              className={`tabular-nums ${d.isOpen ? "" : "text-[var(--demo-muted)]"}`}
            >
              {d.isOpen
                ? d.ranges.map((r) => `${r.open} – ${fmt(r.close)}`).join(", ")
                : "Κλειστά"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
