"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

import { saveLeadsAction, searchLeadsAction, type SearchLeadsData } from "@/app/(studio)/hunter/actions";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, ScorePill, type Tone } from "@/components/ui/display";
import { Checkbox, Field, FormMessage, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import {
  type LeadCandidate,
  type LeadFilters,
  type PresetKey,
  type WebsiteStatus,
  PRESET_KEYS,
  PRESET_LABELS,
  WEBSITE_STATUSES,
  WEBSITE_STATUS_LABELS,
  applyLeadFilters,
  formatRatingEl,
} from "@/types/domain";

const KEYWORD_SUGGESTIONS = [
  "Συνεργεία Αυτοκινήτων",
  "Φανοποιεία",
  "Ηλεκτρολόγοι Αυτοκινήτων",
  "Φυσικοθεραπευτήρια",
  "Οδοντίατροι",
  "Κέντρα Αισθητικής",
  "Ταβέρνες",
  "Μεζεδοπωλεία",
  "Καφέ",
  "Φούρνοι",
  "Κομμωτήρια",
  "Κουρεία",
  "Λογιστικά Γραφεία",
  "Υδραυλικοί",
  "Γυμναστήρια",
];

const CITY_SUGGESTIONS = [
  "Αθήνα", "Θεσσαλονίκη", "Πάτρα", "Ηράκλειο", "Λάρισα", "Βόλος", "Ιωάννινα", "Χανιά", "Καλαμάτα", "Πειραιάς",
  "Ρόδος", "Κέρκυρα", "Σέρρες", "Καβάλα", "Τρίκαλα", "Λαμία", "Χαλκίδα", "Κομοτηνή", "Αλεξανδρούπολη", "Κατερίνη",
];

const WEBSITE_TONES: Record<WebsiteStatus, Tone> = {
  none: "accent",
  social_only: "warn",
  has_website: "neutral",
};

type SortKey = "score" | "reviews" | "rating" | "name";

function scoreTitle(c: LeadCandidate): string {
  const b = c.score_breakdown;
  return [
    `Κριτικές: ${b.reviews}`,
    `Βαθμολογία: ${b.rating}`,
    `Επικοινωνία: ${b.contact}`,
    `Φωτογραφίες: ${b.photos}`,
    `Κλάδος: ${b.sector}`,
    `Ευκαιρία: ${b.opportunity}`,
    b.penalty ? `Ποινή: −${b.penalty}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function HunterClient() {
  const [keyword, setKeyword] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [limit, setLimit] = useState(20);

  const [data, setData] = useState<SearchLeadsData | null>(null);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [websiteStatuses, setWebsiteStatuses] = useState<WebsiteStatus[]>(["none", "social_only"]);
  const [minReviews, setMinReviews] = useState(0);
  const [minRating, setMinRating] = useState(0);
  const [minScore, setMinScore] = useState(0);
  const [requirePhone, setRequirePhone] = useState(false);
  const [requireMobile, setRequireMobile] = useState(false);
  const [presetKeys, setPresetKeys] = useState<PresetKey[]>([]);
  const [text, setText] = useState("");
  const [hideSaved, setHideSaved] = useState(false);
  const [sort, setSort] = useState<SortKey>("score");

  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();

  const filters: LeadFilters = {
    websiteStatuses,
    minReviews: minReviews || undefined,
    minRating: minRating || undefined,
    minScore: minScore || undefined,
    requirePhone,
    requireMobile,
    presetKeys,
    text: text || undefined,
  };

  const visible = useMemo(() => {
    if (!data) return [];
    const filtered = applyLeadFilters(data.candidates, filters).filter((c) => !(hideSaved && existing.has(c.dedupe_key)));
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sort) {
        case "reviews":
          return b.review_count - a.review_count;
        case "rating":
          return (b.rating ?? 0) - (a.rating ?? 0);
        case "name":
          return a.name.localeCompare(b.name, "el");
        default:
          return b.quality_score - a.quality_score;
      }
    });
    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, existing, hideSaved, sort, websiteStatuses, minReviews, minRating, minScore, requirePhone, requireMobile, presetKeys, text]);

  const selectable = visible.filter((c) => !existing.has(c.dedupe_key));
  const allSelected = selectable.length > 0 && selectable.every((c) => selected.has(c.dedupe_key));

  function runSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startSearch(async () => {
      const result = await searchLeadsAction({ keyword, city, area: area || undefined, limit });
      if (!result.ok) {
        setError(result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] ?? result.error : result.error);
        return;
      }
      setData(result.data);
      setExisting(new Set(result.data.existingKeys));
      setSelected(new Set());
    });
  }

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(selectable.map((c) => c.dedupe_key)));
  }

  function saveSelected() {
    if (!data) return;
    const chosen = data.candidates.filter((c) => selected.has(c.dedupe_key));
    setError(null);
    setNotice(null);
    startSave(async () => {
      const result = await saveLeadsAction(chosen);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setExisting((prev) => new Set([...prev, ...chosen.map((c) => c.dedupe_key)]));
      setSelected(new Set());
      setNotice(
        `${result.message ?? "Αποθηκεύτηκαν."}${result.data.enrichFailed ? ` (${result.data.enrichFailed} χωρίς εμπλουτισμό κριτικών)` : ""}`,
      );
    });
  }

  function toggleIn<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  return (
    <div className="space-y-6">
      {/* Αναζήτηση */}
      <form onSubmit={runSearch} className="grid gap-4 rounded-lg border border-ink-700 bg-ink-900 p-5 md:grid-cols-[2fr_1.4fr_1.2fr_0.7fr_auto] md:items-end">
        <Field label="Κλάδος / Keyword" htmlFor="kw">
          <Input id="kw" list="kw-list" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="π.χ. Συνεργεία Αυτοκινήτων" required minLength={2} />
          <datalist id="kw-list">
            {KEYWORD_SUGGESTIONS.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
        </Field>
        <Field label="Πόλη" htmlFor="city">
          <Input id="city" list="city-list" value={city} onChange={(e) => setCity(e.target.value)} placeholder="π.χ. Λάρισα" required minLength={2} />
          <datalist id="city-list">
            {CITY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Περιοχή (προαιρετικά)" htmlFor="area">
          <Input id="area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="π.χ. Καλαμαριά" />
        </Field>
        <Field label="Όριο" htmlFor="limit">
          <Select id="limit" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            {[10, 20, 40, 60].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" size="md" loading={searching} className="h-10">
          Αναζήτηση
        </Button>
      </form>

      <FormMessage>{error}</FormMessage>
      <FormMessage tone="success">
        {notice ? (
          <>
            {notice}{" "}
            <Link href="/pipeline" className="underline underline-offset-2">
              Άνοιγμα pipeline →
            </Link>
          </>
        ) : null}
      </FormMessage>

      {data ? (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* Φίλτρα */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Website</p>
              <div className="flex flex-wrap gap-1.5">
                {WEBSITE_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setWebsiteStatuses((prev) => toggleIn(prev, s))}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs transition-colors",
                      websiteStatuses.includes(s) ? "border-accent bg-accent/10 text-accent" : "border-ink-700 text-ink-400 hover:text-ink-200",
                    )}
                  >
                    {WEBSITE_STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Preset κλάδου</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_KEYS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPresetKeys((prev) => toggleIn(prev, p))}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs transition-colors",
                      presetKeys.includes(p) ? "border-accent bg-accent/10 text-accent" : "border-ink-700 text-ink-400 hover:text-ink-200",
                    )}
                  >
                    {PRESET_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>
            <Field label={`Ελάχ. κριτικές: ${minReviews}`} htmlFor="minReviews">
              <input id="minReviews" type="range" min={0} max={100} step={5} value={minReviews} onChange={(e) => setMinReviews(Number(e.target.value))} className="accent-[#d7ff4d]" />
            </Field>
            <Field label={`Ελάχ. βαθμολογία: ${minRating ? formatRatingEl(minRating) : "—"}`} htmlFor="minRating">
              <input id="minRating" type="range" min={0} max={5} step={0.1} value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} className="accent-[#d7ff4d]" />
            </Field>
            <Field label={`Ελάχ. score: ${minScore}`} htmlFor="minScore">
              <input id="minScore" type="range" min={0} max={100} step={5} value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className="accent-[#d7ff4d]" />
            </Field>
            <div className="space-y-2 text-sm text-ink-300">
              <label className="flex items-center gap-2">
                <Checkbox checked={requirePhone} onChange={(e) => setRequirePhone(e.target.checked)} /> Με τηλέφωνο
              </label>
              <label className="flex items-center gap-2">
                <Checkbox checked={requireMobile} onChange={(e) => setRequireMobile(e.target.checked)} /> Με κινητό (WhatsApp/Viber)
              </label>
              <label className="flex items-center gap-2">
                <Checkbox checked={hideSaved} onChange={(e) => setHideSaved(e.target.checked)} /> Απόκρυψη αποθηκευμένων
              </label>
            </div>
            <Field label="Αναζήτηση κειμένου" htmlFor="text">
              <Input id="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Όνομα, περιοχή…" />
            </Field>
          </aside>

          {/* Αποτελέσματα */}
          <section className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-400">
                <span className="tabular font-semibold text-ink-100">{visible.length}</span> από {data.candidates.length} αποτελέσματα ·{" "}
                «{data.meta.query}»
              </p>
              <div className="flex items-center gap-2">
                <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-8 w-auto text-xs" aria-label="Ταξινόμηση">
                  <option value="score">Score ↓</option>
                  <option value="reviews">Κριτικές ↓</option>
                  <option value="rating">Βαθμολογία ↓</option>
                  <option value="name">Όνομα Α–Ω</option>
                </Select>
                <Button size="sm" onClick={saveSelected} disabled={selected.size === 0} loading={saving}>
                  Αποθήκευση {selected.size ? `(${selected.size})` : ""}
                </Button>
              </div>
            </div>
            {data.meta.warnings.map((w) => (
              <p key={w} className="text-xs text-warn">
                {w}
              </p>
            ))}

            {visible.length === 0 ? (
              <EmptyState title="Κανένα αποτέλεσμα με αυτά τα φίλτρα" description="Χαλάρωσε τα φίλτρα ή δοκίμασε άλλη περιοχή." />
            ) : (
              <div className="scroll-thin overflow-x-auto rounded-lg border border-ink-700">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="border-b border-ink-700 bg-ink-900 text-[11px] uppercase tracking-[0.08em] text-ink-400">
                    <tr>
                      <th className="w-10 px-3 py-3">
                        <Checkbox checked={allSelected} onChange={toggleAll} aria-label="Επιλογή όλων" />
                      </th>
                      <th className="px-3 py-3 font-medium">Επιχείρηση</th>
                      <th className="px-3 py-3 font-medium">Website</th>
                      <th className="px-3 py-3 font-medium">Κριτικές</th>
                      <th className="px-3 py-3 font-medium">Τηλέφωνο</th>
                      <th className="px-3 py-3 text-right font-medium">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800">
                    {visible.map((c) => {
                      const saved = existing.has(c.dedupe_key);
                      const isSelected = selected.has(c.dedupe_key);
                      return (
                        <tr
                          key={c.dedupe_key}
                          onClick={() => !saved && toggle(c.dedupe_key)}
                          className={cn(
                            "transition-colors",
                            saved ? "opacity-55" : "cursor-pointer hover:bg-ink-850",
                            isSelected && "bg-accent/[0.06]",
                          )}
                        >
                          <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                            <Checkbox checked={isSelected} disabled={saved} onChange={() => toggle(c.dedupe_key)} aria-label={`Επιλογή ${c.name}`} />
                          </td>
                          <td className="max-w-[320px] px-3 py-3">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-medium text-ink-100">{c.name}</span>
                              {saved ? <Badge tone="ok">Αποθηκευμένο</Badge> : null}
                            </div>
                            <p className="truncate text-xs text-ink-400">
                              {c.category} · {c.address ?? c.city}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <Badge tone={WEBSITE_TONES[c.website_status]}>{WEBSITE_STATUS_LABELS[c.website_status]}</Badge>
                            {c.social_links[0] ? (
                              <a
                                href={c.social_links[0].url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="mt-1 block max-w-[160px] truncate text-[11px] text-ink-500 hover:text-ink-300"
                              >
                                {c.social_links[0].platform}
                              </a>
                            ) : c.website_url ? (
                              <a
                                href={c.website_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="mt-1 block max-w-[160px] truncate text-[11px] text-ink-500 hover:text-ink-300"
                              >
                                {c.website_url.replace(/^https?:\/\/(www\.)?/, "")}
                              </a>
                            ) : null}
                          </td>
                          <td className="tabular px-3 py-3">
                            {c.rating !== null ? (
                              <span className="text-ink-100">
                                {formatRatingEl(c.rating)} <span className="text-warn">★</span>
                              </span>
                            ) : (
                              <span className="text-ink-500">—</span>
                            )}
                            <span className="ml-1.5 text-xs text-ink-400">({c.review_count})</span>
                          </td>
                          <td className="tabular px-3 py-3 text-ink-200">
                            {c.phone ?? <span className="text-ink-500">—</span>}
                            {c.phone_is_mobile ? <span className="ml-1.5 text-[10px] uppercase text-accent">κιν.</span> : null}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <ScorePill score={c.quality_score} title={scoreTitle(c)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <EmptyState
          title="Ξεκίνα μια αναζήτηση"
          description="Δοκίμασε π.χ. «Συνεργεία Αυτοκινήτων» στη «Λάρισα». Με τον mock πάροχο τα αποτελέσματα είναι δοκιμαστικά και δωρεάν."
        />
      )}
    </div>
  );
}
