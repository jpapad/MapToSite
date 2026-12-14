"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";

import {
  generateDemoAction,
  saveDemoContentAction,
  setDemoPublishedAction,
  updateChangeRequestAction,
} from "@/app/(studio)/demos/[leadId]/actions";
import { DemoRenderer } from "@/components/demo/demo-renderer";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { cn, formatDateTimeEl, relativeTimeEl } from "@/lib/utils";
import {
  ACCENT_SWATCHES,
  CHANGE_REQUEST_STATUSES,
  CHANGE_REQUEST_STATUS_LABELS,
  CHANGE_REQUEST_TYPE_LABELS,
  CTA_ACTIONS,
  DEMO_ICONS,
  DEMO_SECTION_KEYS,
  DEMO_SECTION_LABELS,
  DemoContentSchema,
  PRESET_KEYS,
  PRESET_LABELS,
  PRESET_STYLE_DEFAULTS,
  formatRatingEl,
  normalizeGreekPhone,
  type Cta,
  type CtaAction,
  type DemoChangeRequest,
  type DemoContentJSON,
  type DemoHoursDay,
  type DemoIcon,
  type PresetKey,
} from "@/types/domain";

import { ListEditor } from "./list-editor";

const CTA_ACTION_LABELS: Record<CtaAction, string> = {
  call: "Κλήση",
  whatsapp: "WhatsApp",
  viber: "Viber",
  email: "Email",
  directions: "Οδηγίες χάρτη",
  anchor: "Μετάβαση σε ενότητα",
  change_request: "Φόρμα αιτήματος",
};

type Tab = "theme" | "hero" | "highlights" | "services" | "about" | "reviews" | "faq" | "hours" | "contact" | "sections" | "requests";

export interface DemoStudioProps {
  lead: { id: string; name: string; city: string | null; phone: string | null; stage: string };
  demo: {
    id: string;
    slug: string;
    isPublished: boolean;
    viewsCount: number;
    lastViewedAt: string | null;
    ctaClicks: number;
    version: number;
    content: DemoContentJSON;
  };
  publicUrl: string;
  changeRequests: DemoChangeRequest[];
  aiEnabled: boolean;
}

function parseRanges(text: string): DemoHoursDay["ranges"] {
  return text
    .split(",")
    .map((part) => part.trim().match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => ({ open: `${m[1]!.padStart(2, "0")}:${m[2]}`, close: `${m[3]!.padStart(2, "0")}:${m[4]}` }))
    .slice(0, 4);
}

const rangesToText = (ranges: DemoHoursDay["ranges"]) => ranges.map((r) => `${r.open}-${r.close}`).join(", ");

export function DemoStudio({ lead, demo, publicUrl, changeRequests, aiEnabled }: DemoStudioProps) {
  const router = useRouter();
  const [content, setContent] = useState<DemoContentJSON>(demo.content);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(demo.content));
  const [published, setPublished] = useState(demo.isPublished);
  const [tab, setTab] = useState<Tab>("hero");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [message, setMessage] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [requests, setRequests] = useState(changeRequests);
  const [pending, startTransition] = useTransition();

  const dirty = useMemo(() => JSON.stringify(content) !== savedSnapshot, [content, savedSnapshot]);
  const openRequests = requests.filter((r) => r.status === "new" || r.status === "in_progress").length;

  const set = <K extends keyof DemoContentJSON>(key: K, value: DemoContentJSON[K]) => setContent((c) => ({ ...c, [key]: value }));

  const save = useCallback(() => {
    const parsed = DemoContentSchema.safeParse(content);
    if (!parsed.success) {
      setIssues(parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(" › ")}: ${i.message}`));
      setMessage({ tone: "error", text: "Υπάρχουν σφάλματα στο περιεχόμενο." });
      return;
    }
    setIssues([]);
    startTransition(async () => {
      const result = await saveDemoContentAction(demo.id, parsed.data);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        if (result.fieldErrors) setIssues(Object.entries(result.fieldErrors).map(([k, v]) => `${k}: ${v[0]}`));
        return;
      }
      setSavedSnapshot(JSON.stringify(parsed.data));
      setMessage({ tone: "success", text: `Αποθηκεύτηκε (έκδοση ${result.data.version}).` });
    });
  }, [content, demo.id]);

  // Cmd/Ctrl+S για αποθήκευση
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  // Προειδοποίηση για μη αποθηκευμένες αλλαγές
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function togglePublish() {
    startTransition(async () => {
      if (!published && dirty) {
        const parsed = DemoContentSchema.safeParse(content);
        if (!parsed.success) {
          setMessage({ tone: "error", text: "Διόρθωσε τα σφάλματα πριν τη δημοσίευση." });
          return;
        }
        const saved = await saveDemoContentAction(demo.id, parsed.data);
        if (!saved.ok) {
          setMessage({ tone: "error", text: saved.error });
          return;
        }
        setSavedSnapshot(JSON.stringify(parsed.data));
      }
      const result = await setDemoPublishedAction(demo.id, !published);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setPublished(result.data.published);
      setMessage({ tone: "success", text: result.message ?? "OK" });
      router.refresh();
    });
  }

  function regenerate(useAI: boolean) {
    if (dirty && !window.confirm("Οι μη αποθηκευμένες αλλαγές θα χαθούν. Συνέχεια;")) return;
    if (!dirty && !window.confirm("Το τρέχον κείμενο θα αντικατασταθεί με νέο. Συνέχεια;")) return;
    startTransition(async () => {
      const result = await generateDemoAction({ leadId: lead.id, presetKey: content.meta.presetKey, useAI });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setContent(result.data.content);
      setSavedSnapshot(JSON.stringify(result.data.content));
      setMessage({
        tone: result.data.warnings.length ? "info" : "success",
        text: result.data.warnings[0] ?? (result.data.generator === "llm" ? "Νέο κείμενο από AI." : "Νέο αυτόματο κείμενο."),
      });
    });
  }

  function applyPreset(key: PresetKey) {
    const defaults = PRESET_STYLE_DEFAULTS[key];
    setContent((c) => ({
      ...c,
      meta: { ...c.meta, presetKey: key },
      theme: { ...defaults.theme },
      sections: { ...c.sections, order: [...defaults.sectionOrder] },
    }));
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setMessage({ tone: "success", text: "Ο σύνδεσμος αντιγράφηκε." });
    } catch {
      setMessage({ tone: "error", text: publicUrl });
    }
  }

  function updateRequest(id: string, status: DemoChangeRequest["status"]) {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    startTransition(async () => {
      const result = await updateChangeRequestAction({ id, status });
      if (!result.ok) setMessage({ tone: "error", text: result.error });
    });
  }

  const galleryUrls = content.gallery.images.map((i) => i.url);

  const tabs: Array<{ key: Tab; label: string; badge?: number }> = [
    { key: "theme", label: "Θέμα" },
    { key: "hero", label: "Hero" },
    { key: "highlights", label: "Γιατί εμάς" },
    { key: "services", label: "Υπηρεσίες" },
    { key: "about", label: "Σχετικά" },
    { key: "reviews", label: "Κριτικές" },
    { key: "faq", label: "FAQ" },
    { key: "hours", label: "Ωράριο" },
    { key: "contact", label: "Επικοινωνία" },
    { key: "sections", label: "Ενότητες" },
    { key: "requests", label: "Αιτήματα", badge: openRequests },
  ];

  const ctaEditor = (cta: Cta, onChange: (c: Cta) => void) => (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Κείμενο κουμπιού">
        <Input value={cta.label} maxLength={60} onChange={(e) => onChange({ ...cta, label: e.target.value })} />
      </Field>
      <Field label="Ενέργεια">
        <Select value={cta.action} onChange={(e) => onChange({ ...cta, action: e.target.value as CtaAction, target: e.target.value === "anchor" ? "#services" : null })}>
          {CTA_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {CTA_ACTION_LABELS[a]}
            </option>
          ))}
        </Select>
      </Field>
      {cta.action === "anchor" ? (
        <Field label="Ενότητα" className="col-span-2">
          <Select value={cta.target ?? "#services"} onChange={(e) => onChange({ ...cta, target: e.target.value })}>
            {DEMO_SECTION_KEYS.filter((k) => k !== "hero").map((k) => (
              <option key={k} value={`#${k}`}>
                {DEMO_SECTION_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </div>
  );

  const iconSelect = (value: DemoIcon | null | undefined, onChange: (icon: DemoIcon) => void) => (
    <Select value={value ?? "check"} onChange={(e) => onChange(e.target.value as DemoIcon)}>
      {DEMO_ICONS.map((icon) => (
        <option key={icon} value={icon}>
          {icon}
        </option>
      ))}
    </Select>
  );

  const imagePicker = (value: string | null | undefined, onChange: (url: string | null) => void) => (
    <div className="space-y-2">
      {galleryUrls.length ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onChange(null)} className={cn("h-14 w-20 rounded border text-[10px] text-ink-400", !value ? "border-accent" : "border-ink-700")}>
            Χωρίς
          </button>
          {galleryUrls.map((url) => (
            <button key={url} type="button" onClick={() => onChange(url)} className={cn("h-14 w-20 overflow-hidden rounded border-2", value === url ? "border-accent" : "border-transparent")}>
              <img src={url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      <Input value={value ?? ""} placeholder="https://… (URL εικόνας)" onChange={(e) => onChange(e.target.value || null)} />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 border-b border-ink-800 pb-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="mb-1 flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-accent">
            Demo Studio
            <Badge tone={published ? "ok" : "neutral"}>{published ? "Δημοσιευμένο" : "Πρόχειρο"}</Badge>
            {dirty ? <Badge tone="warn">Μη αποθηκευμένο</Badge> : null}
          </p>
          <h1 className="truncate font-display text-3xl font-semibold text-ink-100">{lead.name}</h1>
          <p className="mt-1 text-sm text-ink-400">
            {demo.viewsCount} προβολές · {demo.ctaClicks} κλικ επικοινωνίας
            {demo.lastViewedAt ? ` · τελευταία προβολή ${relativeTimeEl(demo.lastViewedAt)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => regenerate(false)} disabled={pending}>
            ↻ Αυτόματο κείμενο
          </Button>
          {aiEnabled ? (
            <Button variant="outline" size="sm" onClick={() => regenerate(true)} disabled={pending}>
              ✦ Ξαναγράψε με AI
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={copyLink}>
            Αντιγραφή link
          </Button>
          <ButtonLink href={`${publicUrl}?preview=1`} external size="sm" variant="secondary">
            Άνοιγμα ↗
          </ButtonLink>
          <ButtonLink href={`/pipeline?lead=${lead.id}`} size="sm" variant="secondary">
            Outreach
          </ButtonLink>
          <Button variant={published ? "danger" : "secondary"} size="sm" onClick={togglePublish} disabled={pending}>
            {published ? "Απόσυρση" : "Δημοσίευση"}
          </Button>
          <Button size="sm" onClick={save} loading={pending} disabled={!dirty}>
            Αποθήκευση
          </Button>
        </div>
      </div>

      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      {issues.length ? (
        <ul className="space-y-1 rounded-md border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          {issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      ) : null}
      {published ? (
        <p className="text-xs text-ink-400">
          Δημόσιο link:{" "}
          <a href={`${publicUrl}?preview=1`} target="_blank" rel="noopener noreferrer" className="font-mono text-ink-200 underline-offset-2 hover:underline">
            {publicUrl}
          </a>
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[440px_1fr]">
        {/* Editor */}
        <section className="min-w-0">
          <div className="scroll-thin mb-4 flex gap-1 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                  tab === t.key ? "bg-ink-700 text-ink-100" : "text-ink-400 hover:bg-ink-850 hover:text-ink-200",
                )}
              >
                {t.label}
                {t.badge ? <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold text-ink-950">{t.badge}</span> : null}
              </button>
            ))}
          </div>

          <div className="scroll-thin space-y-5 rounded-lg border border-ink-700 bg-ink-900 p-5 xl:max-h-[calc(100vh-260px)] xl:overflow-y-auto">
            {tab === "theme" ? (
              <>
                <Field label="Preset κλάδου" hint="Αλλάζει χρώματα, γραμματοσειρές, σειρά ενοτήτων και στυλ hero.">
                  <Select value={content.meta.presetKey} onChange={(e) => applyPreset(e.target.value as PresetKey)}>
                    {PRESET_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {PRESET_LABELS[k]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Χρώμα (accent)">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={content.theme.primaryColor}
                      onChange={(e) => set("theme", { ...content.theme, primaryColor: e.target.value.toUpperCase() })}
                      className="h-9 w-12 cursor-pointer rounded border border-ink-700 bg-transparent"
                      aria-label="Επιλογή χρώματος"
                    />
                    {ACCENT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => set("theme", { ...content.theme, primaryColor: c })}
                        className={cn("h-7 w-7 rounded-full border-2", content.theme.primaryColor.toUpperCase() === c ? "border-ink-100" : "border-transparent")}
                        style={{ background: c }}
                        aria-label={`Χρώμα ${c}`}
                      />
                    ))}
                  </div>
                </Field>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Φόντο">
                    <Select value={content.theme.surfaceMode} onChange={(e) => set("theme", { ...content.theme, surfaceMode: e.target.value as "dark" | "light" })}>
                      <option value="light">Φωτεινό</option>
                      <option value="dark">Σκούρο</option>
                    </Select>
                  </Field>
                  <Field label="Γραμματοσειρά">
                    <Select value={content.theme.fontStyle} onChange={(e) => set("theme", { ...content.theme, fontStyle: e.target.value as DemoContentJSON["theme"]["fontStyle"] })}>
                      <option value="modern">Μοντέρνα</option>
                      <option value="classic">Κλασική</option>
                      <option value="friendly">Φιλική</option>
                    </Select>
                  </Field>
                  <Field label="Γωνίες">
                    <Select value={content.theme.radius} onChange={(e) => set("theme", { ...content.theme, radius: e.target.value as DemoContentJSON["theme"]["radius"] })}>
                      <option value="none">Ίσιες</option>
                      <option value="sm">Λίγο</option>
                      <option value="md">Μέτρια</option>
                      <option value="lg">Στρογγυλές</option>
                    </Select>
                  </Field>
                </div>
                <Field label={`SEO τίτλος (${content.meta.seoTitle.length}/70)`}>
                  <Input value={content.meta.seoTitle} maxLength={70} onChange={(e) => set("meta", { ...content.meta, seoTitle: e.target.value })} />
                </Field>
                <Field label={`SEO περιγραφή (${content.meta.seoDescription.length}/170)`}>
                  <Textarea value={content.meta.seoDescription} maxLength={170} rows={3} onChange={(e) => set("meta", { ...content.meta, seoDescription: e.target.value })} />
                </Field>
                <Field label="Υπότιτλος footer">
                  <Input value={content.footer.tagline} maxLength={200} onChange={(e) => set("footer", { ...content.footer, tagline: e.target.value })} />
                </Field>
              </>
            ) : null}

            {tab === "hero" ? (
              <>
                <Field label="Μικρός τίτλος (eyebrow)">
                  <Input value={content.hero.eyebrow} maxLength={80} onChange={(e) => set("hero", { ...content.hero, eyebrow: e.target.value })} />
                </Field>
                <Field label={`Τίτλος (${content.hero.title.length}/120)`}>
                  <Textarea value={content.hero.title} maxLength={120} rows={2} onChange={(e) => set("hero", { ...content.hero, title: e.target.value })} />
                </Field>
                <Field label={`Υπότιτλος (${content.hero.subtitle.length}/320)`}>
                  <Textarea value={content.hero.subtitle} maxLength={320} rows={3} onChange={(e) => set("hero", { ...content.hero, subtitle: e.target.value })} />
                </Field>
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Κύριο κουμπί</p>
                  {ctaEditor(content.hero.primaryCta, (cta) => set("hero", { ...content.hero, primaryCta: cta }))}
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">
                    <Checkbox
                      checked={Boolean(content.hero.secondaryCta)}
                      onChange={(e) =>
                        set("hero", { ...content.hero, secondaryCta: e.target.checked ? { label: "Οδηγίες χάρτη", action: "directions", target: null } : null })
                      }
                    />
                    Δεύτερο κουμπί
                  </label>
                  {content.hero.secondaryCta ? ctaEditor(content.hero.secondaryCta, (cta) => set("hero", { ...content.hero, secondaryCta: cta })) : null}
                </div>
                <Field label="Εικόνα hero">{imagePicker(content.hero.imageUrl, (url) => set("hero", { ...content.hero, imageUrl: url }))}</Field>
                {content.reviews.aggregate ? (
                  <label className="flex items-center gap-2 text-sm text-ink-300">
                    <Checkbox
                      checked={Boolean(content.hero.badge)}
                      onChange={(e) => {
                        const agg = content.reviews.aggregate!;
                        set("hero", {
                          ...content.hero,
                          badge: e.target.checked ? { rating: agg.rating, reviewCount: agg.count, label: `${formatRatingEl(agg.rating)} στο Google` } : null,
                        });
                      }}
                    />
                    Εμφάνιση βαθμολογίας Google στο hero
                  </label>
                ) : null}
              </>
            ) : null}

            {tab === "highlights" ? (
              <>
                <Field label="Τίτλος ενότητας">
                  <Input value={content.highlights.title} maxLength={100} onChange={(e) => set("highlights", { ...content.highlights, title: e.target.value })} />
                </Field>
                <ListEditor
                  items={content.highlights.items}
                  max={6}
                  addLabel="Πλεονέκτημα"
                  itemLabel={(h) => h.title}
                  createItem={() => ({ icon: "check" as DemoIcon, title: "Νέο πλεονέκτημα", description: "", theme: null, evidence: null })}
                  onChange={(items) => set("highlights", { ...content.highlights, items })}
                  renderItem={(h, update) => (
                    <>
                      <div className="grid grid-cols-[1fr_120px] gap-3">
                        <Field label="Τίτλος">
                          <Input value={h.title} maxLength={70} onChange={(e) => update({ ...h, title: e.target.value })} />
                        </Field>
                        <Field label="Εικονίδιο">{iconSelect(h.icon, (icon) => update({ ...h, icon }))}</Field>
                      </div>
                      <Field label="Περιγραφή">
                        <Textarea value={h.description} maxLength={260} rows={2} onChange={(e) => update({ ...h, description: e.target.value })} />
                      </Field>
                      {h.evidence ? (
                        <div className="rounded border border-ink-700 p-2 text-xs text-ink-400">
                          <p className="italic">«{h.evidence.quote}» — {h.evidence.author}</p>
                          <button type="button" className="mt-1 text-danger/80 hover:text-danger" onClick={() => update({ ...h, evidence: null })}>
                            Αφαίρεση αποσπάσματος
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                />
              </>
            ) : null}

            {tab === "services" ? (
              <>
                <Field label="Τίτλος ενότητας">
                  <Input value={content.services.title} maxLength={100} onChange={(e) => set("services", { ...content.services, title: e.target.value })} />
                </Field>
                <Field label="Εισαγωγή">
                  <Textarea value={content.services.intro} maxLength={400} rows={3} onChange={(e) => set("services", { ...content.services, intro: e.target.value })} />
                </Field>
                <ListEditor
                  items={content.services.items}
                  max={12}
                  addLabel="Υπηρεσία"
                  itemLabel={(s) => s.name}
                  createItem={() => ({ name: "Νέα υπηρεσία", description: "", icon: "check" as DemoIcon, priceHint: null })}
                  onChange={(items) => set("services", { ...content.services, items })}
                  renderItem={(s, update) => (
                    <>
                      <div className="grid grid-cols-[1fr_120px] gap-3">
                        <Field label="Όνομα">
                          <Input value={s.name} maxLength={80} onChange={(e) => update({ ...s, name: e.target.value })} />
                        </Field>
                        <Field label="Εικονίδιο">{iconSelect(s.icon, (icon) => update({ ...s, icon }))}</Field>
                      </div>
                      <Field label="Περιγραφή">
                        <Textarea value={s.description} maxLength={260} rows={2} onChange={(e) => update({ ...s, description: e.target.value })} />
                      </Field>
                      <Field label="Ένδειξη τιμής (προαιρετικά)">
                        <Input value={s.priceHint ?? ""} maxLength={60} placeholder="π.χ. από 35€" onChange={(e) => update({ ...s, priceHint: e.target.value || null })} />
                      </Field>
                    </>
                  )}
                />
              </>
            ) : null}

            {tab === "about" ? (
              <>
                <Field label="Τίτλος">
                  <Input value={content.about.title} maxLength={100} onChange={(e) => set("about", { ...content.about, title: e.target.value })} />
                </Field>
                <ListEditor
                  items={content.about.paragraphs}
                  max={4}
                  addLabel="Παράγραφος"
                  createItem={() => ""}
                  onChange={(paragraphs) => set("about", { ...content.about, paragraphs })}
                  renderItem={(p, update) => <Textarea value={p} maxLength={900} rows={4} onChange={(e) => update(e.target.value)} />}
                />
                <Field label="Εικόνα">{imagePicker(content.about.imageUrl, (url) => set("about", { ...content.about, imageUrl: url }))}</Field>
              </>
            ) : null}

            {tab === "reviews" ? (
              <>
                <Field label="Τίτλος">
                  <Input value={content.reviews.title} maxLength={100} onChange={(e) => set("reviews", { ...content.reviews, title: e.target.value })} />
                </Field>
                {content.reviews.aggregate ? (
                  <p className="text-xs text-ink-400">
                    Σύνολο: {content.reviews.aggregate.rating}★ από {content.reviews.aggregate.count} κριτικές ({content.reviews.aggregate.sourceLabel})
                  </p>
                ) : null}
                <ListEditor
                  items={content.reviews.items}
                  max={8}
                  addLabel="Κριτική"
                  itemLabel={(r) => r.author}
                  createItem={() => ({ author: "Πελάτης", rating: 5, text: "", relativeTime: null })}
                  onChange={(items) => set("reviews", { ...content.reviews, items })}
                  renderItem={(r, update) => (
                    <>
                      <div className="grid grid-cols-[1fr_90px] gap-3">
                        <Field label="Συντάκτης">
                          <Input value={r.author} maxLength={80} onChange={(e) => update({ ...r, author: e.target.value })} />
                        </Field>
                        <Field label="Αστέρια">
                          <Select value={r.rating} onChange={(e) => update({ ...r, rating: Number(e.target.value) })}>
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      </div>
                      <Textarea value={r.text} maxLength={600} rows={3} onChange={(e) => update({ ...r, text: e.target.value })} />
                    </>
                  )}
                />
              </>
            ) : null}

            {tab === "faq" ? (
              <>
                <Field label="Τίτλος">
                  <Input value={content.faq.title} maxLength={100} onChange={(e) => set("faq", { ...content.faq, title: e.target.value })} />
                </Field>
                <ListEditor
                  items={content.faq.items}
                  max={10}
                  addLabel="Ερώτηση"
                  itemLabel={(f) => f.question}
                  createItem={() => ({ question: "Νέα ερώτηση;", answer: "Απάντηση." })}
                  onChange={(items) => set("faq", { ...content.faq, items })}
                  renderItem={(f, update) => (
                    <>
                      <Input value={f.question} maxLength={160} onChange={(e) => update({ ...f, question: e.target.value })} />
                      <Textarea value={f.answer} maxLength={600} rows={3} onChange={(e) => update({ ...f, answer: e.target.value })} />
                    </>
                  )}
                />
              </>
            ) : null}

            {tab === "hours" ? (
              <>
                <p className="text-xs text-ink-400">Μορφή ωρών: «09:00-14:00, 17:00-21:00».</p>
                {(content.hours.days.length
                  ? content.hours.days
                  : ["Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο", "Κυριακή"].map((label, i) => ({ isoDay: i + 1, label, isOpen: false, ranges: [] }))
                ).map((day, idx, all) => (
                  <div key={day.isoDay} className="grid grid-cols-[96px_80px_1fr] items-center gap-3">
                    <span className="text-sm text-ink-200">{day.label}</span>
                    <label className="flex items-center gap-1.5 text-xs text-ink-400">
                      <Checkbox
                        checked={day.isOpen}
                        onChange={(e) => {
                          const days = all.map((d, i) => (i === idx ? { ...d, isOpen: e.target.checked, ranges: e.target.checked && !d.ranges.length ? [{ open: "09:00", close: "17:00" }] : d.ranges } : d));
                          set("hours", { ...content.hours, days });
                        }}
                      />
                      Ανοιχτά
                    </label>
                    <Input
                      key={`${day.isoDay}-${rangesToText(day.ranges)}`}
                      defaultValue={rangesToText(day.ranges)}
                      disabled={!day.isOpen}
                      onBlur={(e) => {
                        const ranges = parseRanges(e.target.value);
                        const days = all.map((d, i) => (i === idx ? { ...d, ranges, isOpen: ranges.length > 0 } : d));
                        set("hours", { ...content.hours, days });
                      }}
                    />
                  </div>
                ))}
                <Field label="Σημείωση">
                  <Input value={content.hours.note ?? ""} maxLength={200} placeholder="π.χ. Αύγουστο κλειστά 10-20/8" onChange={(e) => set("hours", { ...content.hours, note: e.target.value || null })} />
                </Field>
              </>
            ) : null}

            {tab === "contact" ? (
              <>
                <Field label="Τίτλος ενότητας CTA">
                  <Input value={content.contact.ctaTitle} maxLength={120} onChange={(e) => set("contact", { ...content.contact, ctaTitle: e.target.value })} />
                </Field>
                <Field label="Κείμενο CTA">
                  <Textarea value={content.contact.ctaText} maxLength={400} rows={3} onChange={(e) => set("contact", { ...content.contact, ctaText: e.target.value })} />
                </Field>
                <Field label="Τηλέφωνο" hint={content.contact.phoneE164 ? `Διεθνής μορφή: ${content.contact.phoneE164}` : "Μη αναγνωρίσιμο τηλέφωνο"}>
                  <Input
                    value={content.contact.phone ?? ""}
                    onChange={(e) => {
                      const normalized = normalizeGreekPhone(e.target.value);
                      set("contact", {
                        ...content.contact,
                        phone: e.target.value || null,
                        phoneE164: normalized?.e164 ?? null,
                        whatsappE164: normalized?.isMobile ? normalized.e164 : content.contact.whatsappE164 && normalized ? normalized.e164 : null,
                      });
                    }}
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm text-ink-300">
                  <Checkbox
                    checked={Boolean(content.contact.whatsappE164)}
                    disabled={!content.contact.phoneE164}
                    onChange={(e) => set("contact", { ...content.contact, whatsappE164: e.target.checked ? content.contact.phoneE164 : null })}
                  />
                  Το τηλέφωνο έχει WhatsApp / Viber
                </label>
                <Field label="Email">
                  <Input type="email" value={content.contact.email ?? ""} onChange={(e) => set("contact", { ...content.contact, email: e.target.value || null })} />
                </Field>
                <Field label="Διεύθυνση">
                  <Input value={content.contact.address ?? ""} maxLength={300} onChange={(e) => set("contact", { ...content.contact, address: e.target.value || null })} />
                </Field>
                <Field label="Link Google Maps">
                  <Input value={content.contact.mapsUrl ?? ""} onChange={(e) => set("contact", { ...content.contact, mapsUrl: e.target.value || null })} />
                </Field>
              </>
            ) : null}

            {tab === "sections" ? (
              <>
                <p className="text-xs text-ink-400">Σειρά & ορατότητα ενοτήτων της σελίδας.</p>
                <div className="space-y-1.5">
                  {content.sections.order.map((key, idx) => (
                    <div key={key} className="flex items-center gap-3 rounded-md border border-ink-700 bg-ink-950/40 px-3 py-2">
                      <Checkbox
                        checked={content.sections.enabled[key] !== false}
                        disabled={key === "hero" || key === "contact"}
                        onChange={(e) => set("sections", { ...content.sections, enabled: { ...content.sections.enabled, [key]: e.target.checked } })}
                        aria-label={`Ορατότητα ${DEMO_SECTION_LABELS[key]}`}
                      />
                      <span className="flex-1 text-sm text-ink-200">{DEMO_SECTION_LABELS[key]}</span>
                      <button
                        type="button"
                        className="rounded px-1.5 text-ink-400 hover:bg-ink-800 disabled:opacity-30"
                        disabled={idx <= 1}
                        onClick={() => {
                          const order = [...content.sections.order];
                          [order[idx - 1], order[idx]] = [order[idx]!, order[idx - 1]!];
                          set("sections", { ...content.sections, order });
                        }}
                        aria-label="Πάνω"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="rounded px-1.5 text-ink-400 hover:bg-ink-800 disabled:opacity-30"
                        disabled={idx === 0 || idx === content.sections.order.length - 1}
                        onClick={() => {
                          const order = [...content.sections.order];
                          [order[idx + 1], order[idx]] = [order[idx]!, order[idx + 1]!];
                          set("sections", { ...content.sections, order });
                        }}
                        aria-label="Κάτω"
                      >
                        ↓
                      </button>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Φωτογραφίες ({content.gallery.images.length}/12)</p>
                  <ListEditor
                    items={content.gallery.images}
                    max={12}
                    addLabel="Φωτογραφία (URL)"
                    createItem={() => ({ url: "", alt: content.meta.businessName })}
                    onChange={(images) => set("gallery", { ...content.gallery, images })}
                    renderItem={(img, update) => (
                      <div className="flex gap-3">
                        {img.url ? <img src={img.url} alt="" className="h-14 w-20 shrink-0 rounded object-cover" /> : null}
                        <Input value={img.url} placeholder="https://…" onChange={(e) => update({ ...img, url: e.target.value })} />
                      </div>
                    )}
                  />
                </div>
              </>
            ) : null}

            {tab === "requests" ? (
              requests.length === 0 ? (
                <p className="text-sm text-ink-400">Δεν υπάρχουν αιτήματα ακόμα. Θα εμφανιστούν εδώ όταν ο ιδιοκτήτης συμπληρώσει τη φόρμα στο demo.</p>
              ) : (
                <ul className="space-y-3">
                  {requests.map((r) => (
                    <li key={r.id} className="rounded-md border border-ink-700 bg-ink-950/40 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <Badge tone={r.request_type === "go_live" ? "accent" : r.request_type === "not_interested" ? "danger" : "info"}>
                          {CHANGE_REQUEST_TYPE_LABELS[r.request_type]}
                        </Badge>
                        <span className="text-xs text-ink-500">{formatDateTimeEl(r.created_at)}</span>
                      </div>
                      <p className="whitespace-pre-line text-sm text-ink-200">{r.message}</p>
                      <p className="mt-2 text-xs text-ink-400">
                        {[r.requester_name, r.requester_phone, r.requester_email].filter(Boolean).join(" · ") || "Χωρίς στοιχεία"}
                      </p>
                      <Select value={r.status} onChange={(e) => updateRequest(r.id, e.target.value as DemoChangeRequest["status"])} className="mt-3 h-8 text-xs">
                        {CHANGE_REQUEST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {CHANGE_REQUEST_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </Select>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </div>
        </section>

        {/* Live preview */}
        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.12em] text-ink-400">Ζωντανή προεπισκόπηση</p>
            <div className="flex rounded-md border border-ink-700 p-0.5 text-xs">
              {(["desktop", "mobile"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDevice(d)}
                  className={cn("rounded px-3 py-1", device === d ? "bg-ink-700 text-ink-100" : "text-ink-400")}
                >
                  {d === "desktop" ? "Desktop" : "Κινητό"}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-ink-700 bg-ink-850 p-3">
            <div
              className={cn(
                "scroll-thin mx-auto overflow-y-auto overflow-x-hidden rounded-md bg-white shadow-2xl transition-[max-width] duration-300 xl:h-[calc(100vh-280px)]",
                device === "mobile" ? "h-[760px] max-w-[390px]" : "h-[760px] max-w-full",
              )}
            >
              <DemoRenderer content={content} slug={null} />
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-500">Στην προεπισκόπηση δεν καταγράφονται προβολές ή κλικ. Συντόμευση αποθήκευσης: ⌘/Ctrl + S.</p>
        </section>
      </div>
      <p className="text-xs text-ink-500">
        Έκδοση {demo.version} · <Link href="/demos" className="hover:text-ink-300">Όλα τα demos</Link>
      </p>
    </div>
  );
}
