"use client";

import { useMemo, useState, useTransition } from "react";

import { updateLeadAction } from "@/app/(studio)/pipeline/actions";
import { Badge, ScorePill } from "@/components/ui/display";
import { shortName } from "@/lib/data/overview";
import { Checkbox, FormMessage, Input, Select } from "@/components/ui/form";
import {
  leadCategory,
  leadLocation,
  type PipelineDemo,
  type PipelineLead,
} from "@/lib/data/pipeline";
import { cn, relativeTimeEl } from "@/lib/utils";
import {
  LEAD_STAGES,
  LEAD_STAGE_LABELS,
  OPEN_LEAD_STAGES,
  WEBSITE_STATUS_LABELS,
  formatEuro,
  formatRatingEl,
  normalizeGreek,
  type LeadStage,
} from "@/types/domain";

import { LeadDrawer } from "./lead-drawer";

const STAGE_ACCENT: Record<LeadStage, string> = {
  new_lead: "bg-ink-400",
  demo_ready: "bg-info",
  contacted: "bg-warn",
  viewed_demo: "bg-[#c084fc]",
  negotiating: "bg-accent",
  won: "bg-ok",
  lost: "bg-danger",
};

export function isDue(lead: PipelineLead, now = Date.now()): boolean {
  return (
    !lead.do_not_contact &&
    OPEN_LEAD_STAGES.includes(lead.stage) &&
    Boolean(lead.next_followup_at) &&
    new Date(lead.next_followup_at!).getTime() <= now
  );
}

export function PipelineBoard({
  initialLeads,
  demos,
  baseUrl,
  senderName,
  followupDays,
  aiLabel,
  replyAssistantEnabled = true,
  initialLeadId,
  initialFollowupOnly,
}: {
  initialLeads: PipelineLead[];
  demos: Record<string, PipelineDemo>;
  baseUrl: string;
  senderName: string;
  aiLabel: string | null;
  replyAssistantEnabled?: boolean;
  followupDays: number;
  initialLeadId: string | null;
  initialFollowupOnly: boolean;
}) {
  const [leads, setLeads] = useState(initialLeads);
  const [view, setView] = useState<"board" | "list">("board");
  const [text, setText] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [groupBy, setGroupBy] = useState<"none" | "location" | "category">(
    "location",
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [minScore, setMinScore] = useState(0);
  const [followupOnly, setFollowupOnly] = useState(initialFollowupOnly);
  const [showClosed, setShowClosed] = useState(true);
  const [openLeadId, setOpenLeadId] = useState<string | null>(initialLeadId);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStage | null>(null);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [, startTransition] = useTransition();
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const q = normalizeGreek(text);
    return leads.filter((l) => {
      if (location && leadLocation(l) !== location) return false;
      if (category && leadCategory(l) !== category) return false;
      if (minScore && l.quality_score < minScore) return false;
      if (followupOnly && !isDue(l, now)) return false;
      if (!showClosed && (l.stage === "won" || l.stage === "lost"))
        return false;
      if (
        q &&
        !normalizeGreek(
          [
            l.name,
            l.city,
            l.area,
            l.category,
            l.search_location,
            leadCategory(l),
          ]
            .filter(Boolean)
            .join(" "),
        ).includes(q)
      )
        return false;
      return true;
    });
  }, [
    leads,
    text,
    location,
    category,
    minScore,
    followupOnly,
    showClosed,
    now,
  ]);

  // Επιλογές φίλτρων με πλήθος. Κάθε λίστα μετρά με βάση το άλλο φίλτρο, ώστε οι αριθμοί να συμφωνούν.
  const locationOptions = useMemo(
    () =>
      countBy(
        leads.filter((l) => !category || leadCategory(l) === category),
        leadLocation,
      ),
    [leads, category],
  );
  const categoryOptions = useMemo(
    () =>
      countBy(
        leads.filter((l) => !location || leadLocation(l) === location),
        leadCategory,
      ),
    [leads, location],
  );

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: "", leads: filtered }];
    const keyOf = groupBy === "location" ? leadLocation : leadCategory;
    const map = new Map<string, PipelineLead[]>();
    for (const l of filtered) {
      const k = keyOf(l);
      const arr = map.get(k);
      if (arr) arr.push(l);
      else map.set(k, [l]);
    }
    return [...map.entries()]
      .sort(
        (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "el"),
      )
      .map(([key, items]) => ({ key, leads: items }));
  }, [filtered, groupBy]);

  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const byStage = useMemo(() => {
    const map = Object.fromEntries(
      LEAD_STAGES.map((s) => [s, [] as PipelineLead[]]),
    ) as Record<LeadStage, PipelineLead[]>;
    for (const l of filtered) map[l.stage].push(l);
    return map;
  }, [filtered]);

  const dueCount = leads.filter((l) => isDue(l, now)).length;
  const openValue = leads
    .filter((l) => OPEN_LEAD_STAGES.includes(l.stage))
    .reduce((sum, l) => sum + (l.estimated_deal_value ?? 0), 0);

  const replaceLead = (updated: PipelineLead) =>
    setLeads((prev) =>
      prev.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)),
    );

  function moveLead(leadId: string, stage: LeadStage) {
    const previous = leads.find((l) => l.id === leadId);
    if (!previous || previous.stage === stage) return;
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage } : l)),
    );
    startTransition(async () => {
      const result = await updateLeadAction({ leadId, patch: { stage } });
      if (!result.ok) {
        setLeads((prev) => prev.map((l) => (l.id === leadId ? previous : l)));
        setMessage({ tone: "error", text: result.error });
        return;
      }
      replaceLead(result.data);
      setMessage(
        result.message ? { tone: "success", text: result.message } : null,
      );
    });
  }

  const openLead = leads.find((l) => l.id === openLeadId) ?? null;
  const stages = showClosed
    ? LEAD_STAGES
    : LEAD_STAGES.filter((s) => s !== "won" && s !== "lost");

  return (
    <div className="space-y-4">
      {/* Φίλτρα */}
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Αναζήτηση…"
          className="h-9 w-52"
        />
        <Select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="h-9 w-52"
          aria-label="Τοποθεσία"
        >
          <option value="">Όλες οι τοποθεσίες</option>
          {locationOptions.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </Select>
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 w-52"
          aria-label="Κατηγορία"
        >
          <option value="">Όλες οι κατηγορίες</option>
          {categoryOptions.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </Select>
        <Select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="h-9 w-36"
          aria-label="Ελάχιστο score"
        >
          <option value={0}>Κάθε score</option>
          <option value={45}>Score ≥ 45</option>
          <option value={60}>Score ≥ 60</option>
          <option value={75}>Score ≥ 75</option>
        </Select>
        <button
          type="button"
          onClick={() => setFollowupOnly((v) => !v)}
          className={cn(
            "flex h-9 items-center gap-2 rounded-md border px-3 text-sm",
            followupOnly
              ? "border-danger/50 bg-danger/10 text-danger"
              : "border-ink-700 text-ink-300 hover:text-ink-100",
          )}
        >
          Απαιτούν follow-up
          <span className="tabular rounded-full bg-danger px-1.5 text-[10px] font-semibold text-ink-950">
            {dueCount}
          </span>
        </button>
        <label className="flex items-center gap-2 text-sm text-ink-400">
          <Checkbox
            checked={showClosed}
            onChange={(e) => setShowClosed(e.target.checked)}
          />{" "}
          Κερδισμένα/χαμένα
        </label>
        <div className="ml-auto flex items-center gap-4">
          {view === "list" ? (
            <Select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}
              className="h-8 w-44 text-xs"
              aria-label="Ομαδοποίηση"
            >
              <option value="location">Ομάδες: τοποθεσία</option>
              <option value="category">Ομάδες: κατηγορία</option>
              <option value="none">Χωρίς ομάδες</option>
            </Select>
          ) : null}
          <span className="text-xs text-ink-400">
            Ανοιχτή αξία:{" "}
            <span className="tabular font-semibold text-ink-100">
              {formatEuro(openValue)}
            </span>
          </span>
          <div className="flex rounded-md border border-ink-700 p-0.5 text-xs">
            {(["board", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  "rounded px-3 py-1",
                  view === v ? "bg-ink-700 text-ink-100" : "text-ink-400",
                )}
              >
                {v === "board" ? "Kanban" : "Λίστα"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {message ? (
        <FormMessage tone={message.tone}>{message.text}</FormMessage>
      ) : null}

      {view === "board" ? (
        <div className="scroll-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8 lg:-mx-10 lg:px-10">
          {stages.map((stage) => {
            const items = byStage[stage];
            // Άδειες στήλες μαζεύουν σε στενή λωρίδα· ανοίγουν όταν σέρνεις κάρτα για να δεχτούν drop.
            const collapsed = items.length === 0 && !dragId;
            const value = items.reduce(
              (s, l) => s + (l.estimated_deal_value ?? 0),
              0,
            );
            return (
              <section
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverStage(stage);
                }}
                onDragLeave={() =>
                  setOverStage((s) => (s === stage ? null : s))
                }
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || dragId;
                  if (id) moveLead(id, stage);
                  setDragId(null);
                  setOverStage(null);
                }}
                className={cn(
                  "flex shrink-0 flex-col rounded-xl border bg-ink-900 transition-[width,background-color,border-color]",
                  collapsed ? "w-12" : "w-[300px] xl:w-auto xl:min-w-[280px] xl:max-w-[380px] xl:flex-1 xl:basis-0",
                  overStage === stage
                    ? "border-accent/60 bg-ink-850"
                    : "border-ink-800",
                )}
              >
                {collapsed ? (
                  <div className="flex flex-1 flex-col items-center gap-3 py-3" title={`${LEAD_STAGE_LABELS[stage]}: κανένα lead`}>
                    <span className={cn("h-2 w-2 rounded-full", STAGE_ACCENT[stage])} />
                    <span className="text-xs font-medium text-ink-400 [writing-mode:vertical-rl]">
                      {LEAD_STAGE_LABELS[stage]}
                    </span>
                    <span className="tabular text-[11px] text-ink-600">0</span>
                  </div>
                ) : (
                <>
                <header className="flex items-center justify-between gap-2 border-b border-ink-800 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        STAGE_ACCENT[stage],
                      )}
                    />
                    <h2 className="text-sm font-semibold text-ink-100">
                      {LEAD_STAGE_LABELS[stage]}
                    </h2>
                    <span className="tabular text-xs text-ink-500">
                      {items.length}
                    </span>
                  </div>
                  {value ? (
                    <span className="tabular text-[11px] text-ink-400">
                      {formatEuro(value)}
                    </span>
                  ) : null}
                </header>
                <div className="scroll-thin flex max-h-[calc(100vh-300px)] min-h-32 flex-col gap-2 overflow-y-auto p-2">
                  {items.map((lead) => {
                    const demo = demos[lead.id];
                    const due = isDue(lead, now);
                    return (
                      <article
                        key={lead.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", lead.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDragId(lead.id);
                        }}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => setOpenLeadId(lead.id)}
                        className={cn(
                          "cursor-pointer rounded-lg border bg-ink-850 p-3.5 transition-all hover:-translate-y-px hover:border-ink-500",
                          due ? "border-danger/40" : "border-ink-700",
                          dragId === lead.id && "opacity-40",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <h3 className="min-w-0 flex-1 text-[14px] font-semibold leading-snug text-ink-100 [overflow-wrap:anywhere]" title={lead.name}>
                            {shortName(lead.name, 60)}
                          </h3>
                          <ScorePill score={lead.quality_score} />
                        </div>
                        <dl className="mt-2 space-y-1 text-xs text-ink-400">
                          <div className="flex items-center gap-1.5">
                            <dt className="sr-only">Κατηγορία</dt>
                            <CardIcon d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01" />
                            <dd className="truncate">{leadCategory(lead)}</dd>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <dt className="sr-only">Τοποθεσία</dt>
                            <CardIcon d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
                            <dd className="truncate">{lead.area && lead.area !== leadLocation(lead) ? `${lead.area}, ${leadLocation(lead)}` : leadLocation(lead)}</dd>
                          </div>
                          {lead.rating !== null || lead.phone ? (
                            <div className="flex items-center gap-3">
                              {lead.rating !== null ? (
                                <dd className="tabular flex items-center gap-1">
                                  <span className="text-warn">★</span>
                                  <span className="text-ink-200">{formatRatingEl(lead.rating)}</span>
                                  <span className="text-ink-500">({lead.review_count})</span>
                                </dd>
                              ) : null}
                              {lead.phone ? (
                                <dd className="tabular flex min-w-0 items-center gap-1 truncate">
                                  <CardIcon d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
                                  {lead.phone}
                                </dd>
                              ) : null}
                            </div>
                          ) : null}
                        </dl>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-ink-800 pt-2.5">
                          {demo ? (
                            <Badge tone={demo.isPublished ? "info" : "neutral"} title="Προβολές demo">
                              {demo.isPublished ? `Demo · ${demo.views} ${demo.views === 1 ? "προβολή" : "προβολές"}` : "Πρόχειρο demo"}
                            </Badge>
                          ) : (
                            <Badge>{WEBSITE_STATUS_LABELS[lead.website_status]}</Badge>
                          )}
                          {lead.estimated_deal_value ? <Badge tone="accent">{formatEuro(lead.estimated_deal_value)}</Badge> : null}
                          {due ? <Badge tone="danger">Follow-up</Badge> : null}
                          {lead.do_not_contact ? <Badge tone="danger">Όχι επαφή</Badge> : null}
                        </div>
                        {/* Επιλογή σταδίου για touch συσκευές (χωρίς drag & drop) */}
                        <select
                          value={lead.stage}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            moveLead(lead.id, e.target.value as LeadStage)
                          }
                          className="mt-2.5 h-7 w-full rounded border border-ink-700 bg-ink-900 px-1.5 text-[11px] text-ink-300 md:hidden"
                          aria-label="Αλλαγή σταδίου"
                        >
                          {LEAD_STAGES.map((s) => (
                            <option key={s} value={s}>
                              {LEAD_STAGE_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </article>
                    );
                  })}
                  {items.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-ink-700 px-2 py-8 text-center text-xs text-ink-500">
                      Άφησε την κάρτα εδώ
                    </p>
                  ) : null}
                </div>
                </>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="scroll-thin overflow-x-auto rounded-lg border border-ink-700">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-ink-700 bg-ink-900 text-[11px] uppercase tracking-[0.08em] text-ink-400">
              <tr>
                <th className="px-4 py-3 font-medium">Επιχείρηση</th>
                <th className="px-4 py-3 font-medium">Στάδιο</th>
                <th className="px-4 py-3 text-right font-medium">Score</th>
                <th className="px-4 py-3 font-medium">Demo</th>
                <th className="px-4 py-3 text-right font-medium">Αξία</th>
                <th className="px-4 py-3 font-medium">Follow-up</th>
                <th className="px-4 py-3 font-medium">Τελ. επαφή</th>
              </tr>
            </thead>
            {groups.map((group) => {
              const isCollapsed = collapsed.has(group.key);
              const groupValue = group.leads.reduce(
                (sum, l) => sum + (l.estimated_deal_value ?? 0),
                0,
              );
              return (
                <tbody
                  key={group.key || "all"}
                  className="divide-y divide-ink-800 border-b border-ink-800"
                >
                  {group.key ? (
                    <tr className="bg-ink-900/70">
                      <td colSpan={7} className="px-4 py-2">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.key)}
                          aria-expanded={!isCollapsed}
                          className="flex w-full items-center gap-2 text-left"
                        >
                          <span
                            className={cn(
                              "text-ink-500 transition-transform",
                              isCollapsed ? "" : "rotate-90",
                            )}
                          >
                            ›
                          </span>
                          <span className="text-sm font-semibold text-ink-100">
                            {group.key}
                          </span>
                          <span className="tabular rounded-full bg-ink-800 px-2 text-[11px] text-ink-300">
                            {group.leads.length}
                          </span>
                          {groupValue ? (
                            <span className="tabular ml-auto text-xs text-ink-400">
                              {formatEuro(groupValue)}
                            </span>
                          ) : null}
                        </button>
                      </td>
                    </tr>
                  ) : null}
                  {(isCollapsed ? [] : group.leads).map((lead) => {
                    const demo = demos[lead.id];
                    const due = isDue(lead, now);
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => setOpenLeadId(lead.id)}
                        className="cursor-pointer hover:bg-ink-850"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink-100">
                            {lead.name}
                          </p>
                          <p className="text-xs text-ink-500">
                            {groupBy === "category"
                              ? leadLocation(lead)
                              : groupBy === "location"
                                ? leadCategory(lead)
                                : `${leadCategory(lead)} · ${leadLocation(lead)}`}
                          </p>
                        </td>
                        <td
                          className="px-4 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Select
                            value={lead.stage}
                            onChange={(e) =>
                              moveLead(lead.id, e.target.value as LeadStage)
                            }
                            className="h-8 w-40 text-xs"
                          >
                            {LEAD_STAGES.map((s) => (
                              <option key={s} value={s}>
                                {LEAD_STAGE_LABELS[s]}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <ScorePill score={lead.quality_score} />
                        </td>
                        <td className="px-4 py-3 text-ink-300">
                          {demo
                            ? demo.isPublished
                              ? `◉ ${demo.views} προβολές`
                              : "Πρόχειρο"
                            : "—"}
                        </td>
                        <td className="tabular px-4 py-3 text-right text-ink-200">
                          {lead.estimated_deal_value
                            ? formatEuro(lead.estimated_deal_value)
                            : "—"}
                        </td>
                        <td
                          className={cn(
                            "px-4 py-3",
                            due ? "text-danger" : "text-ink-400",
                          )}
                        >
                          {lead.next_followup_at
                            ? relativeTimeEl(lead.next_followup_at)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-ink-400">
                          {lead.last_contacted_at
                            ? relativeTimeEl(lead.last_contacted_at)
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {openLead ? (
        <LeadDrawer
          key={openLead.id}
          lead={openLead}
          demo={demos[openLead.id] ?? null}
          baseUrl={baseUrl}
          aiLabel={aiLabel}
          replyAssistantEnabled={replyAssistantEnabled}
          senderName={senderName}
          followupDays={followupDays}
          onClose={() => setOpenLeadId(null)}
          onLeadChange={replaceLead}
          onStageChange={(stage) => moveLead(openLead.id, stage)}
        />
      ) : null}
    </div>
  );
}

/** Πλήθος ανά κλειδί, ταξινομημένο φθίνουσα. */
function countBy(
  items: PipelineLead[],
  keyOf: (l: PipelineLead) => string,
): Array<[string, number]> {
  const map = new Map<string, number>();
  for (const l of items) map.set(keyOf(l), (map.get(keyOf(l)) ?? 0) + 1);
  return [...map.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "el"),
  );
}

function CardIcon({ d }: { d: string }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ink-500" aria-hidden>
      <path d={d} />
    </svg>
  );
}
