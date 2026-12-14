"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import {
  findCompetitorsAction,
  generateOutreachDraftAction,
  getLeadDetailsAction,
  logOutreachAction,
  updateLeadAction,
  type LeadDetails,
} from "@/app/(studio)/pipeline/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, ScorePill } from "@/components/ui/display";
import { Drawer } from "@/components/ui/drawer";
import { ReplyAssistantPanel } from "./reply-assistant";
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { PipelineDemo, PipelineLead } from "@/lib/data/pipeline";
import { cn, formatDateTimeEl, relativeTimeEl } from "@/lib/utils";
import {
  CHANGE_REQUEST_TYPE_LABELS,
  DEFAULT_OUTREACH_TEMPLATES,
  LEAD_STAGES,
  LEAD_STAGE_LABELS,
  OUTREACH_CHANNEL_LABELS,
  OUTREACH_OUTCOMES,
  OUTREACH_OUTCOME_LABELS,
  REVIEW_THEME_PHRASES,
  TEMPLATE_VARIABLE_LABELS,
  WEBSITE_STATUS_LABELS,
  buildMailtoLink,
  buildTelLink,
  buildTemplateVars,
  buildViberChatLink,
  buildWhatsAppLink,
  competitorSentence,
  formatRatingEl,
  interpolateTemplate,
  type LeadStage,
  type OutreachChannel,
  type OutreachOutcome,
} from "@/types/domain";

type ComposeChannel = "whatsapp" | "viber" | "email" | "phone";
const COMPOSE_CHANNELS: ComposeChannel[] = ["whatsapp", "viber", "email", "phone"];

function toDateInput(value: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function LeadDrawer({
  lead,
  demo,
  baseUrl,
  senderName,
  followupDays,
  aiLabel,
  replyAssistantEnabled,
  onClose,
  onLeadChange,
  onStageChange,
}: {
  lead: PipelineLead;
  demo: PipelineDemo | null;
  baseUrl: string;
  senderName: string;
  followupDays: number;
  /** «Gemini» / «Claude», ή null αν το AI δεν είναι ρυθμισμένο */
  aiLabel: string | null;
  replyAssistantEnabled: boolean;
  onClose: () => void;
  onLeadChange: (lead: PipelineLead) => void;
  onStageChange: (stage: LeadStage) => void;
}) {
  const [tab, setTab] = useState<"outreach" | "reply" | "details">("outreach");
  const [details, setDetails] = useState<LeadDetails | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [aiPending, startAiTransition] = useTransition();
  const [competitorsPending, startCompetitorsTransition] = useTransition();

  // Στοιχεία CRM
  const [value, setValue] = useState(lead.estimated_deal_value?.toString() ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [followupDate, setFollowupDate] = useState(toDateInput(lead.next_followup_at));
  const [lostReason, setLostReason] = useState(lead.lost_reason ?? "");

  // Outreach
  const defaultChannel: ComposeChannel = lead.phone_is_mobile ? "whatsapp" : lead.email ? "email" : "phone";
  const [channel, setChannel] = useState<ComposeChannel>(defaultChannel);
  const isFollowupStage = lead.stage === "contacted" || lead.stage === "viewed_demo" || lead.stage === "negotiating";
  const templatesForChannel = DEFAULT_OUTREACH_TEMPLATES.filter((t) => t.channel === channel);
  const [templateKey, setTemplateKey] = useState(
    () =>
      DEFAULT_OUTREACH_TEMPLATES.find((t) => t.channel === defaultChannel && t.kind === (isFollowupStage ? "followup" : "intro"))?.key ??
      DEFAULT_OUTREACH_TEMPLATES.find((t) => t.channel === defaultChannel)!.key,
  );
  // null = χρησιμοποίησε το κείμενο του template· string = ο χρήστης το επεξεργάστηκε
  const [bodyEdit, setBodyEdit] = useState<string | null>(null);
  const [subjectEdit, setSubjectEdit] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<OutreachOutcome>("replied");
  const [fuDays, setFuDays] = useState(followupDays);

  const demoUrl = demo?.isPublished ? `${baseUrl}/d/${demo.slug}` : null;

  useEffect(() => {
    let active = true;
    getLeadDetailsAction(lead.id).then((result) => {
      if (active && result.ok) setDetails(result.data);
    });
    return () => {
      active = false;
    };
  }, [lead.id]);

  const vars = buildTemplateVars({ lead, demoUrl, topTheme: details?.topTheme ?? null, senderName });
  const template = DEFAULT_OUTREACH_TEMPLATES.find((t) => t.key === templateKey) ?? templatesForChannel[0];
  const interpolated = template ? interpolateTemplate(template.body, vars) : null;
  const body = bodyEdit ?? interpolated?.text ?? "";
  const subject = subjectEdit ?? (template?.subject ? interpolateTemplate(template.subject, vars).text : "");
  const setBody = (v: string) => setBodyEdit(v);
  const setSubject = (v: string) => setSubjectEdit(v);

  function writeWithAI() {
    startAiTransition(async () => {
      const result = await generateOutreachDraftAction({
        leadId: lead.id,
        channel,
        kind: template?.kind === "followup" ? "followup" : "intro",
      });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setBodyEdit(result.data.body);
      if (channel === "email" && result.data.subject) setSubjectEdit(result.data.subject);
      setMessage({ tone: "info", text: result.message ?? "Το μήνυμα γράφτηκε. Έλεγξέ το πριν το στείλεις." });
    });
  }

  function findCompetitors() {
    startCompetitorsTransition(async () => {
      const result = await findCompetitorsAction(lead.id);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setDetails((d) => (d ? { ...d, competitors: result.data } : d));
    });
  }

  const competitorLine = competitorSentence(details?.competitors);

  function selectTemplate(key: string) {
    setTemplateKey(key);
    setBodyEdit(null);
    setSubjectEdit(null);
  }

  function changeChannel(next: ComposeChannel) {
    setChannel(next);
    const preferred =
      DEFAULT_OUTREACH_TEMPLATES.find((t) => t.channel === next && t.kind === (isFollowupStage ? "followup" : "intro")) ??
      DEFAULT_OUTREACH_TEMPLATES.find((t) => t.channel === next);
    if (preferred) selectTemplate(preferred.key);
  }

  function log(channelToLog: OutreachChannel, logOutcome: OutreachOutcome, withMessage: boolean, days: number) {
    startTransition(async () => {
      const result = await logOutreachAction({
        leadId: lead.id,
        demoId: demo?.id ?? null,
        channel: channelToLog,
        templateKey: withMessage ? templateKey : null,
        subject: withMessage && channel === "email" ? subject : null,
        messageBody: withMessage ? body : null,
        outcome: logOutcome,
        followupDays: days,
      });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      onLeadChange(result.data.lead);
      setFollowupDate(toDateInput(result.data.lead.next_followup_at));
      setDetails((d) => (d ? { ...d, logs: [result.data.log, ...d.logs] } : d));
      setMessage({
        tone: "success",
        text: `Καταγράφηκε: ${OUTREACH_OUTCOME_LABELS[logOutcome]}${result.data.lead.next_followup_at ? ` · follow-up ${relativeTimeEl(result.data.lead.next_followup_at)}` : ""}.`,
      });
    });
  }

  async function copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function send() {
    if (lead.do_not_contact) return;
    const full = channel === "email" && subject ? `${subject}\n\n${body}` : body;
    if (channel === "whatsapp" && lead.phone_e164) {
      window.open(buildWhatsAppLink(lead.phone_e164, body), "_blank", "noopener,noreferrer");
    } else if (channel === "viber" && lead.phone_e164) {
      await copy(body);
      window.location.href = buildViberChatLink(lead.phone_e164);
    } else if (channel === "email" && lead.email) {
      window.location.href = buildMailtoLink(lead.email, subject, body);
    } else if (channel === "phone" && lead.phone_e164) {
      window.location.href = buildTelLink(lead.phone_e164);
      return; // Για κλήσεις καταγράφεται το αποτέλεσμα χειροκίνητα
    } else {
      const copied = await copy(full);
      setMessage({ tone: copied ? "info" : "error", text: copied ? "Το μήνυμα αντιγράφηκε στο πρόχειρο." : "Δεν ήταν δυνατή η αντιγραφή." });
    }
    log(channel, "sent", true, fuDays);
  }

  function saveDetails() {
    const parsedValue = value.trim() === "" ? null : Number(value.replace(",", "."));
    if (parsedValue !== null && (!Number.isFinite(parsedValue) || parsedValue < 0)) {
      setMessage({ tone: "error", text: "Μη έγκυρη αξία." });
      return;
    }
    startTransition(async () => {
      const result = await updateLeadAction({
        leadId: lead.id,
        patch: {
          estimatedDealValue: parsedValue,
          notes: notes || null,
          nextFollowupAt: followupDate ? new Date(`${followupDate}T10:00:00`).toISOString() : null,
          lostReason: lead.stage === "lost" ? lostReason || null : undefined,
        },
      });
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      onLeadChange(result.data);
      setMessage({ tone: "success", text: "Αποθηκεύτηκε." });
    });
  }

  function toggleDoNotContact(next: boolean) {
    startTransition(async () => {
      const result = await updateLeadAction({ leadId: lead.id, patch: { doNotContact: next } });
      if (result.ok) onLeadChange(result.data);
      else setMessage({ tone: "error", text: result.error });
    });
  }

  const sendLabel: Record<ComposeChannel, string> = {
    whatsapp: lead.phone_e164 ? "Άνοιγμα WhatsApp" : "Αντιγραφή",
    viber: lead.phone_e164 ? "Αντιγραφή & άνοιγμα Viber" : "Αντιγραφή",
    email: lead.email ? "Άνοιγμα email" : "Αντιγραφή",
    phone: lead.phone_e164 ? "Κλήση" : "Χωρίς τηλέφωνο",
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={lead.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <ScorePill score={lead.quality_score} />
          <span>{[lead.category, lead.city].filter(Boolean).join(" · ")}</span>
          {lead.rating !== null ? <span>· {formatRatingEl(lead.rating)}★ ({lead.review_count})</span> : null}
        </span>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <Select value={lead.stage} onChange={(e) => onStageChange(e.target.value as LeadStage)} aria-label="Στάδιο">
            {LEAD_STAGES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STAGE_LABELS[s]}
              </option>
            ))}
          </Select>
          <ButtonLink href={`/demos/${lead.id}`} variant="secondary">
            {demo ? "Demo Studio" : "Δημιουργία demo"}
          </ButtonLink>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="warn">{WEBSITE_STATUS_LABELS[lead.website_status]}</Badge>
          {demo ? (
            <Badge tone={demo.isPublished ? "info" : "neutral"}>
              {demo.isPublished ? `Demo: ${demo.views} προβολές${demo.lastViewedAt ? ` · ${relativeTimeEl(demo.lastViewedAt)}` : ""}` : "Demo πρόχειρο"}
            </Badge>
          ) : (
            <Badge>Χωρίς demo</Badge>
          )}
          {lead.phone ? <Badge>{lead.phone}{lead.phone_is_mobile ? " · κινητό" : ""}</Badge> : null}
          {lead.email ? <Badge>{lead.email}</Badge> : null}
          {lead.google_maps_url ? (
            <a href={lead.google_maps_url} target="_blank" rel="noopener noreferrer" className="text-ink-400 underline-offset-2 hover:text-ink-100 hover:underline">
              Google Maps ↗
            </a>
          ) : null}
        </div>

        {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}

        <div className="flex gap-1 border-b border-ink-800">
          {(["outreach", "reply", "details"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm",
                tab === t ? (t === "reply" ? "border-ai text-ink-100" : "border-accent text-ink-100") : "border-transparent text-ink-400 hover:text-ink-200",
              )}
            >
              {t === "outreach" ? "Outreach" : t === "reply" ? "Απάντηση με AI" : "Στοιχεία & ιστορικό"}
              {t === "reply" && details?.assistantMessages.length ? (
                <span className="tabular rounded-full bg-ai px-1.5 text-[10px] font-semibold text-ai-ink">{details.assistantMessages.length}</span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === "reply" ? (
          <ReplyAssistantPanel
            lead={lead}
            aiLabel={aiLabel}
            enabled={replyAssistantEnabled}
            chat={details?.assistantMessages ?? null}
            defaultChannel={channel}
            onLeadChange={onLeadChange}
            onStageChange={onStageChange}
            onUseReply={(text, c) => {
              setChannel(c);
              setBodyEdit(text);
              setOutcome("replied");
              setTab("outreach");
            }}
          />
        ) : tab === "outreach" ? (
          <div className="space-y-4">
            {lead.do_not_contact ? (
              <FormMessage>Το lead έχει σημειωθεί «Να μην επικοινωνήσω». Η αποστολή είναι απενεργοποιημένη.</FormMessage>
            ) : null}
            <div className="grid grid-cols-4 gap-1 rounded-md border border-ink-700 p-1">
              {COMPOSE_CHANNELS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => changeChannel(c)}
                  className={cn("rounded px-2 py-1.5 text-sm", channel === c ? "bg-ink-700 text-ink-100" : "text-ink-400 hover:text-ink-200")}
                >
                  {OUTREACH_CHANNEL_LABELS[c]}
                </button>
              ))}
            </div>
            <CompetitorsPanel
              snapshot={details?.competitors ?? null}
              loaded={details !== null}
              sentence={competitorLine}
              pending={competitorsPending}
              onFind={findCompetitors}
              onInsert={() => competitorLine && setBody(`${body.trim()}\n\n${competitorLine}`)}
            />
            <div className="flex items-end gap-2">
              <Field label="Template" className="flex-1">
                <Select value={templateKey} onChange={(e) => selectTemplate(e.target.value)}>
                  {templatesForChannel.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                variant="secondary"
                onClick={writeWithAI}
                loading={aiPending}
                disabled={!aiLabel || aiPending || lead.do_not_contact}
                title={aiLabel ? `Γράψε εξατομικευμένο μήνυμα με ${aiLabel}` : "Ρύθμισε AI_PROVIDER και κλειδί στο .env.local"}
              >
                ✨ Γράψε με AI
              </Button>
            </div>
            {bodyEdit !== null ? (
              <button type="button" onClick={() => selectTemplate(templateKey)} className="-mt-2 text-xs text-ink-400 hover:text-ink-100">
                ↺ Επαναφορά στο template
              </button>
            ) : null}
            {channel === "email" ? (
              <Field label="Θέμα">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Field>
            ) : null}
            <Field label={channel === "phone" ? "Σενάριο κλήσης" : "Μήνυμα (επεξεργάσιμο)"}>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={channel === "phone" ? 9 : 10} className="font-sans text-[13px]" />
            </Field>
            {interpolated && interpolated.missing.length ? (
              <p className="text-xs text-warn">
                Λείπουν: {interpolated.missing.map((m) => TEMPLATE_VARIABLE_LABELS[m]).join(", ")}
                {interpolated.missing.includes("demo_url") ? " — δημοσίευσε πρώτα το demo." : ""}
              </p>
            ) : null}
            {details?.topTheme ? (
              <p className="text-xs text-ink-500">Κορυφαίο θετικό σημείο από κριτικές: {REVIEW_THEME_PHRASES[details.topTheme].label}</p>
            ) : null}
            {channel === "whatsapp" && !lead.phone_is_mobile && lead.phone_e164 ? (
              <p className="text-xs text-warn">Το τηλέφωνο φαίνεται σταθερό — πιθανόν να μην έχει WhatsApp.</p>
            ) : null}

            <div className="flex flex-wrap items-end gap-3">
              <Field label="Follow-up σε (ημέρες)" className="w-40">
                <Input type="number" min={0} max={60} value={fuDays} onChange={(e) => setFuDays(Math.max(0, Math.min(60, Number(e.target.value) || 0)))} />
              </Field>
              <Button onClick={send} disabled={pending || lead.do_not_contact || (channel === "phone" && !lead.phone_e164)} loading={pending}>
                {sendLabel[channel]}
              </Button>
              <Button variant="ghost" onClick={async () => setMessage((await copy(body)) ? { tone: "info", text: "Αντιγράφηκε." } : { tone: "error", text: "Αποτυχία αντιγραφής." })}>
                Αντιγραφή
              </Button>
            </div>

            <div className="rounded-md border border-ink-700 bg-ink-950/40 p-4">
              <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Καταγραφή αποτελέσματος</p>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={outcome} onChange={(e) => setOutcome(e.target.value as OutreachOutcome)} className="h-9 w-48">
                  {OUTREACH_OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {OUTREACH_OUTCOME_LABELS[o]}
                    </option>
                  ))}
                </Select>
                <Button variant="secondary" size="sm" onClick={() => log(channel, outcome, false, outcome === "callback" || outcome === "no_answer" ? Math.max(1, fuDays) : fuDays)} disabled={pending}>
                  Καταγραφή
                </Button>
              </div>
              <p className="mt-2 text-xs text-ink-500">
                «Ενδιαφέρεται» → Σε συζήτηση. «Δεν ενδιαφέρεται» → Χάθηκε & δεν ξαναστέλνεται μήνυμα.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Εκτιμώμενη αξία (€)">
                <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="π.χ. 348" />
              </Field>
              <Field label="Επόμενο follow-up">
                <Input type="date" value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} />
              </Field>
            </div>
            {lead.stage === "lost" ? (
              <Field label="Λόγος απώλειας">
                <Input value={lostReason} onChange={(e) => setLostReason(e.target.value)} maxLength={300} />
              </Field>
            ) : null}
            <Field label="Σημειώσεις">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-ink-300">
                <Checkbox checked={lead.do_not_contact} onChange={(e) => toggleDoNotContact(e.target.checked)} />
                Να μην επικοινωνήσω (opt-out)
              </label>
              <Button onClick={saveDetails} loading={pending} size="sm">
                Αποθήκευση
              </Button>
            </div>

            {details?.reviewSnippets.length ? (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Κριτικές</p>
                <ul className="space-y-2">
                  {details.reviewSnippets.map((r, i) => (
                    <li key={i} className="rounded border border-ink-800 p-2.5 text-xs text-ink-300">
                      <span className="text-warn">{"★".repeat(Math.round(r.rating))}</span> «{r.text}» — {r.author}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {details?.changeRequests.length ? (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Αιτήματα από το demo</p>
                <ul className="space-y-2">
                  {details.changeRequests.map((r) => (
                    <li key={r.id} className="rounded border border-ink-800 p-2.5 text-sm">
                      <div className="mb-1 flex items-center justify-between">
                        <Badge tone="accent">{CHANGE_REQUEST_TYPE_LABELS[r.request_type]}</Badge>
                        <span className="text-xs text-ink-500">{formatDateTimeEl(r.created_at)}</span>
                      </div>
                      <p className="text-ink-200">{r.message}</p>
                      <p className="mt-1 text-xs text-ink-500">{[r.requester_name, r.requester_phone, r.requester_email].filter(Boolean).join(" · ")}</p>
                    </li>
                  ))}
                </ul>
                <Link href={`/demos/${lead.id}`} className="mt-2 inline-block text-xs text-ink-400 hover:text-ink-100">
                  Διαχείριση στο Demo Studio →
                </Link>
              </div>
            ) : null}
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Ιστορικό επαφών</p>
          {!details ? (
            <p className="text-xs text-ink-500">Φόρτωση…</p>
          ) : details.logs.length === 0 ? (
            <p className="text-xs text-ink-500">Καμία επαφή ακόμα.</p>
          ) : (
            <ol className="space-y-2 border-l border-ink-700 pl-4">
              {details.logs.map((l) => (
                <li key={l.id} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-ink-500" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink-200">{OUTREACH_CHANNEL_LABELS[l.channel]}</span>
                    <Badge tone={l.outcome === "interested" ? "ok" : l.outcome === "not_interested" ? "danger" : "neutral"}>
                      {OUTREACH_OUTCOME_LABELS[l.outcome]}
                    </Badge>
                    <span className="text-xs text-ink-500">{formatDateTimeEl(l.sent_at)}</span>
                  </div>
                  {l.message_body ? <p className="mt-1 line-clamp-2 text-xs text-ink-400">{l.message_body}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Drawer>
  );
}

function CompetitorsPanel({
  snapshot,
  loaded,
  sentence,
  pending,
  onFind,
  onInsert,
}: {
  snapshot: LeadDetails["competitors"];
  loaded: boolean;
  sentence: string | null;
  pending: boolean;
  onFind: () => void;
  onInsert: () => void;
}) {
  return (
    <div className="rounded-md border border-ink-700 bg-ink-950/40 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-ink-400">Ανταγωνισμός</p>
        <Button variant="ghost" size="sm" onClick={onFind} loading={pending} disabled={!loaded || pending}>
          {snapshot ? "Ανανέωση" : "Βρες ανταγωνιστές"}
        </Button>
      </div>
      {!snapshot ? (
        <p className="mt-1 text-xs text-ink-500">
          Ψάχνει κοντινές επιχειρήσεις του ίδιου κλάδου και μετρά πόσες έχουν ήδη website (1 αναζήτηση Google).
        </p>
      ) : (
        <div className="mt-2 space-y-2 text-sm">
          <p className="text-ink-200">
            <span className="tabular font-semibold text-ink-100">{snapshot.withWebsite}</span> από{" "}
            <span className="tabular">{snapshot.total}</span> κοντινές ({snapshot.radiusKm} km) έχουν website
            {snapshot.socialOnly ? <span className="text-ink-400"> · {snapshot.socialOnly} μόνο social</span> : null}
          </p>
          {snapshot.examples.length ? (
            <ul className="space-y-0.5 text-xs text-ink-400">
              {snapshot.examples.slice(0, 3).map((e) => (
                <li key={e.name} className="truncate">
                  {e.name}
                  {e.distanceKm !== null ? ` · ${String(e.distanceKm).replace(".", ",")} km` : ""}
                  {e.websiteUrl ? (
                    <>
                      {" · "}
                      <a href={e.websiteUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-ink-100 hover:underline">
                        site ↗
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-ink-500">Έλεγχος {relativeTimeEl(snapshot.checkedAt)} · «{snapshot.query}»</span>
            {sentence ? (
              <Button variant="ghost" size="sm" onClick={onInsert}>
                + Στο μήνυμα
              </Button>
            ) : (
              <span className="text-[11px] text-ink-500">Λίγα αποτελέσματα για αξιόπιστο επιχείρημα.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
