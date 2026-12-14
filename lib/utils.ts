/** Ενώνει classNames, αγνοώντας falsy τιμές. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const dateFormatter = new Intl.DateTimeFormat("el-GR", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("el-GR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const relativeFormatter = new Intl.RelativeTimeFormat("el", { numeric: "auto" });

export function formatDateEl(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateFormatter.format(new Date(value));
}

export function formatDateTimeEl(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateTimeFormatter.format(new Date(value));
}

/** «πριν από 3 ημέρες», «σε 2 ημέρες», «σήμερα» */
export function relativeTimeEl(value: string | Date | null | undefined, now: Date = new Date()): string {
  if (!value) return "—";
  const diffMs = new Date(value).getTime() - now.getTime();
  const abs = Math.abs(diffMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < hour) return relativeFormatter.format(Math.round(diffMs / minute), "minute");
  if (abs < day) return relativeFormatter.format(Math.round(diffMs / hour), "hour");
  if (abs < 30 * day) return relativeFormatter.format(Math.round(diffMs / day), "day");
  if (abs < 365 * day) return relativeFormatter.format(Math.round(diffMs / (30 * day)), "month");
  return relativeFormatter.format(Math.round(diffMs / (365 * day)), "year");
}

/** Τιμή του Supabase embed που μπορεί να είναι object ή array. */
export function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export function toNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}
