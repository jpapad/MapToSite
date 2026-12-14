import { FLOW_STEPS, conversionPct } from "@/lib/data/overview";

/**
 * Ροή leads: μια πορτοκαλί λωρίδα που στενεύει σε κάθε στάδιο (πάχος = πλήθος),
 * και γκρι «διαρροές» που δείχνουν πόσα leads σταμάτησαν σε κάθε βήμα.
 * Καθαρό SVG (server component). Οι ετικέτες είναι HTML, ώστε να μην παραμορφώνονται
 * όταν το SVG τεντώνει οριζόντια.
 */

const VB_W = 1000;
const VB_H = 262;
const CY = 110;
const MAX_H = 180;
const NODE_W = 8;
const DROP = 60;
const LOSS_LEN = 150;

const LOSS_TITLES = [
  (n: number) => `${n} χωρίς demo ακόμα`,
  (n: number) => `${n} με demo, χωρίς επαφή ακόμα`,
  (n: number) => `${n} χωρίς ενδιαφέρον ακόμα`,
  (n: number) => `${n} δεν έκλεισαν ακόμα`,
];

const KEEP_TITLES = [
  (n: number) => `${n} πήραν demo`,
  (n: number) => `${n} με επαφή`,
  (n: number) => `${n} έδειξαν ενδιαφέρον`,
  (n: number) => `${n} έγιναν πελάτες`,
];

const f = (n: number) => n.toFixed(1);

export function LeadFlow({ counts }: { counts: number[] }) {
  const max = Math.max(1, counts[0]);
  const heights = counts.map((n) => (n <= 0 ? 0 : Math.max(4, (n / max) * MAX_H)));
  const xs = counts.map((_, i) => (i === counts.length - 1 ? VB_W - NODE_W : (i * VB_W) / (counts.length - 1)));

  const keep: Array<{ d: string; title: string; opacity: number }> = [];
  const loss: Array<{ d: string; title: string }> = [];

  for (let i = 0; i < counts.length - 1; i++) {
    const x0 = xs[i] + NODE_W;
    const x1 = xs[i + 1];
    const mid = (x0 + x1) / 2;
    const top0 = CY - heights[i] / 2;
    const keepBottom0 = top0 + heights[i + 1];
    const top1 = CY - heights[i + 1] / 2;
    const bottom1 = CY + heights[i + 1] / 2;

    if (heights[i + 1] > 0) {
      keep.push({
        d: `M${x0} ${f(top0)} C${mid} ${f(top0)} ${mid} ${f(top1)} ${x1} ${f(top1)} L${x1} ${f(bottom1)} C${mid} ${f(bottom1)} ${mid} ${f(keepBottom0)} ${x0} ${f(keepBottom0)} Z`,
        title: KEEP_TITLES[i](counts[i + 1]),
        opacity: 0.55 + (0.45 * i) / (counts.length - 2),
      });
    }

    const lost = counts[i] - counts[i + 1];
    if (lost > 0) {
      const a = keepBottom0;
      const b = CY + heights[i] / 2;
      const e = x0 + LOSS_LEN;
      const m = x0 + LOSS_LEN / 2;
      loss.push({
        d: `M${x0} ${f(a)} C${m} ${f(a)} ${m} ${f(a + DROP)} ${e} ${f(a + DROP)} L${e} ${f(b + DROP)} C${m} ${f(b + DROP)} ${m} ${f(b)} ${x0} ${f(b)} Z`,
        title: LOSS_TITLES[i](lost),
      });
    }
  }

  const summary = FLOW_STEPS.map((s, i) => `${counts[i]} ${s.label.toLowerCase()}`).join(", ");

  return (
    <div className="relative pt-16">
      <ol className="absolute inset-x-0 top-0 h-14 text-xs text-ink-400">
        {FLOW_STEPS.map((step, i) => {
          const pct = i === 0 ? null : conversionPct(counts[i - 1], counts[i]);
          const last = i === FLOW_STEPS.length - 1;
          return (
            <li
              key={step.key}
              className={last ? "absolute right-0 text-right" : "absolute"}
              style={last ? undefined : { left: `${(i * 100) / (FLOW_STEPS.length - 1)}%` }}
            >
              <span className={`tabular block font-wide text-2xl font-extrabold ${last ? "text-accent-soft" : "text-ink-100"}`}>{counts[i]}</span>
              {step.label}
              {pct !== null ? (
                <span className="hidden sm:inline">
                  {" · "}
                  <span className="tabular text-ink-100">{pct}%</span>
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" className="block h-[220px] w-full" role="img" aria-label={`Ροή leads: ${summary}`}>
        <defs>
          <linearGradient id="flow-keep" x1="0" x2="1">
            <stop offset="0" stopColor="#7c2d12" />
            <stop offset="1" stopColor="var(--color-accent)" />
          </linearGradient>
          <linearGradient id="flow-loss" x1="0" x2="1">
            <stop offset="0" stopColor="#3f3f46" />
            <stop offset="1" stopColor="#3f3f46" stopOpacity="0" />
          </linearGradient>
        </defs>
        {loss.map((p) => (
          <path key={p.d} d={p.d} fill="url(#flow-loss)" className="transition-opacity hover:opacity-80">
            <title>{p.title}</title>
          </path>
        ))}
        {keep.map((p) => (
          <path key={p.d} d={p.d} fill="url(#flow-keep)" fillOpacity={p.opacity}>
            <title>{p.title}</title>
          </path>
        ))}
        {heights.map((h, i) =>
          h > 0 ? (
            <rect key={i} x={xs[i]} y={CY - h / 2} width={NODE_W} height={h} rx={2} fill="var(--color-accent)">
              <title>{`${FLOW_STEPS[i].label}: ${counts[i]}`}</title>
            </rect>
          ) : null,
        )}
      </svg>
    </div>
  );
}
