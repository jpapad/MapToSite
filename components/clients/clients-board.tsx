"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

import { updateSubscriptionAction } from "@/app/(studio)/clients/actions";
import { Button } from "@/components/ui/button";
import { Badge, SectionTitle, type Tone } from "@/components/ui/display";
import { Drawer } from "@/components/ui/drawer";
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { KpiRow, Meter, StatTile } from "@/components/ui/stat";
import type { ClientRow } from "@/lib/data/clients";
import { cn, formatDateEl } from "@/lib/utils";
import {
  BILLING_CYCLES,
  BILLING_CYCLE_LABELS,
  HANDOVER_CHECKLIST_ITEMS,
  HANDOVER_CHECKLIST_LABELS,
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_STATUS_LABELS,
  computeRevenueSummary,
  formatEuro,
  invoiceAmount,
  type BillingCycle,
  type HandoverChecklist,
  type SubscriptionStatus,
} from "@/types/domain";

const STATUS_TONE: Record<SubscriptionStatus, Tone> = {
  pending_launch: "warn",
  active: "ok",
  paused: "neutral",
  cancelled: "danger",
};

function checklistDone(c: ClientRow): number {
  return HANDOVER_CHECKLIST_ITEMS.filter((k) => c.handover_checklist[k]).length;
}

export function ClientsBoard({ initialClients, baseUrl }: { initialClients: ClientRow[]; baseUrl: string }) {
  const [clients, setClients] = useState(initialClients);
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatus | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const summary = useMemo(() => computeRevenueSummary(clients), [clients]);
  const visible = statusFilter === "all" ? clients : clients.filter((c) => c.status === statusFilter);
  const open = clients.find((c) => c.id === openId) ?? null;

  return (
    <div className="space-y-6">
      <KpiRow>
        <StatTile label="MRR" value={formatEuro(summary.mrr)} context="Ενεργές συνδρομές / μήνα" emphasis />
        <StatTile label="ARR" value={formatEuro(summary.arr)} context="MRR × 12" />
        <StatTile label="Ενεργοί πελάτες" value={summary.activeClients} />
        <StatTile label="Σε αναμονή launch" value={summary.pendingLaunch} context={`+${formatEuro(summary.pipelineMrr)} MRR όταν ενεργοποιηθούν`} />
        <StatTile label="Setup fees" value={formatEuro(summary.setupFeesTotal)} context="Μη ακυρωμένες συνδρομές" />
        <StatTile label="Σύνολο συνδρομών" value={clients.length} />
      </KpiRow>

      <div>
        <SectionTitle
          aside={
            <div className="flex flex-wrap gap-1">
              {(["all", ...SUBSCRIPTION_STATUSES] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs",
                    statusFilter === s ? "border-ink-400 bg-ink-800 text-ink-100" : "border-ink-700 text-ink-400 hover:text-ink-200",
                  )}
                >
                  {s === "all" ? "Όλες" : SUBSCRIPTION_STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          }
        >
          Συνδρομές
        </SectionTitle>

        <div className="overflow-x-auto rounded-lg border border-ink-700">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-ink-900 text-left text-xs text-ink-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Πελάτης</th>
                <th className="px-4 py-2.5 font-medium">Κατάσταση</th>
                <th className="px-4 py-2.5 text-right font-medium">€/μήνα</th>
                <th className="px-4 py-2.5 font-medium">Τιμολόγηση</th>
                <th className="px-4 py-2.5 font-medium">Domain</th>
                <th className="px-4 py-2.5 font-medium">Παράδοση</th>
                <th className="px-4 py-2.5 font-medium">Επόμενη χρέωση</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {visible.map((c) => {
                const done = checklistDone(c);
                return (
                  <tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer hover:bg-ink-900/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-100">{c.lead?.name ?? "—"}</p>
                      <p className="text-xs text-ink-500">{[c.lead?.category, c.lead?.city].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[c.status]}>{SUBSCRIPTION_STATUS_LABELS[c.status]}</Badge>
                    </td>
                    <td className="tabular px-4 py-3 text-right text-ink-100">{formatEuro(c.monthly_price)}</td>
                    <td className="px-4 py-3 text-ink-300">
                      {BILLING_CYCLE_LABELS[c.billing_cycle]}
                      {c.billing_cycle !== "monthly" ? <span className="block text-xs text-ink-500">{formatEuro(invoiceAmount(c))} / τιμολόγιο</span> : null}
                    </td>
                    <td className="px-4 py-3 text-ink-300">
                      {c.domain_name ?? <span className="text-ink-500">—</span>}
                      {c.domain_name ? (
                        <span className="mt-0.5 flex gap-1">
                          <Badge tone={c.dns_configured ? "ok" : "neutral"}>DNS {c.dns_configured ? "✓" : "—"}</Badge>
                          <Badge tone={c.ssl_active ? "ok" : "neutral"}>SSL {c.ssl_active ? "✓" : "—"}</Badge>
                        </span>
                      ) : null}
                    </td>
                    <td className="w-40 px-4 py-3">
                      <Meter value={done} max={HANDOVER_CHECKLIST_ITEMS.length} label={`Checklist ${done}/${HANDOVER_CHECKLIST_ITEMS.length}`} />
                      <p className="tabular mt-1 text-xs text-ink-500">
                        {done}/{HANDOVER_CHECKLIST_ITEMS.length}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-ink-300">{c.next_billing_at ? formatDateEl(c.next_billing_at) : <span className="text-ink-500">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {open ? (
        <ClientDrawer
          key={open.id}
          client={open}
          baseUrl={baseUrl}
          onClose={() => setOpenId(null)}
          onSaved={(updated) => setClients((list) => list.map((c) => (c.id === updated.id ? updated : c)))}
        />
      ) : null}
    </div>
  );
}

function ClientDrawer({
  client,
  baseUrl,
  onClose,
  onSaved,
}: {
  client: ClientRow;
  baseUrl: string;
  onClose: () => void;
  onSaved: (c: ClientRow) => void;
}) {
  const [price, setPrice] = useState(String(client.monthly_price));
  const [setupFee, setSetupFee] = useState(String(client.setup_fee));
  const [cycle, setCycle] = useState<BillingCycle>(client.billing_cycle);
  const [status, setStatus] = useState<SubscriptionStatus>(client.status);
  const [domain, setDomain] = useState(client.domain_name ?? "");
  const [dns, setDns] = useState(client.dns_configured);
  const [ssl, setSsl] = useState(client.ssl_active);
  const [checklist, setChecklist] = useState<HandoverChecklist>(client.handover_checklist);
  const [nextBilling, setNextBilling] = useState(client.next_billing_at ?? "");
  const [notes, setNotes] = useState(client.notes ?? "");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  const effectiveChecklist: HandoverChecklist = { ...checklist, dns_configured: dns, ssl_active: ssl };
  const done = HANDOVER_CHECKLIST_ITEMS.filter((k) => effectiveChecklist[k]).length;
  const allDone = done === HANDOVER_CHECKLIST_ITEMS.length;

  function toggle(item: (typeof HANDOVER_CHECKLIST_ITEMS)[number], value: boolean) {
    if (item === "dns_configured") setDns(value);
    else if (item === "ssl_active") setSsl(value);
    else setChecklist((c) => ({ ...c, [item]: value }));
  }

  function save() {
    const num = (v: string) => Number(v.replace(",", "."));
    startTransition(async () => {
      const result = await updateSubscriptionAction({
        subscriptionId: client.id,
        input: {
          monthlyPrice: num(price),
          setupFee: num(setupFee || "0"),
          billingCycle: cycle,
          status,
          domainName: domain.trim() || null,
          dnsConfigured: dns,
          sslActive: ssl,
          handoverChecklist: checklist,
          nextBillingAt: nextBilling || null,
          notes: notes || null,
        },
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setFieldErrors({});
      onSaved(result.data);
      setMessage({ tone: "success", text: result.message ?? "Αποθηκεύτηκε." });
    });
  }

  const err = (k: string) => fieldErrors[`input.${k}`]?.[0] ?? fieldErrors[k]?.[0];

  return (
    <Drawer
      open
      onClose={onClose}
      title={client.lead?.name ?? "Πελάτης"}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[client.status]}>{SUBSCRIPTION_STATUS_LABELS[client.status]}</Badge>
          {client.launched_at ? <span>Launch: {formatDateEl(client.launched_at)}</span> : null}
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-3 text-xs">
            {client.lead ? (
              <Link href={`/demos/${client.lead.id}`} className="text-ink-400 hover:text-ink-100">
                Demo Studio →
              </Link>
            ) : null}
            {client.demo?.is_published ? (
              <a href={`${baseUrl}/d/${client.demo.slug}`} target="_blank" rel="noopener noreferrer" className="text-ink-400 hover:text-ink-100">
                Δημόσιο demo ↗
              </a>
            ) : null}
          </div>
          <Button onClick={save} loading={pending}>
            Αποθήκευση
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}

        <section className="space-y-4">
          <SectionTitle>Συνδρομή</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Κατάσταση">
              <Select value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}>
                {SUBSCRIPTION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {SUBSCRIPTION_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Κύκλος τιμολόγησης">
              <Select value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)}>
                {BILLING_CYCLES.map((b) => (
                  <option key={b} value={b}>
                    {BILLING_CYCLE_LABELS[b]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Τιμή ανά μήνα (€)" error={err("monthlyPrice")}>
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="Setup fee (€)" error={err("setupFee")}>
              <Input inputMode="decimal" value={setupFee} onChange={(e) => setSetupFee(e.target.value)} />
            </Field>
            <Field label="Επόμενη χρέωση">
              <Input type="date" value={nextBilling} onChange={(e) => setNextBilling(e.target.value)} />
            </Field>
            <div className="self-end pb-2 text-xs text-ink-500">
              Ποσό τιμολογίου: <span className="tabular text-ink-200">{formatEuro(Math.max(0, Number(price.replace(",", ".")) || 0) * (cycle === "monthly" ? 1 : cycle === "quarterly" ? 3 : 12))}</span>
            </div>
          </div>
          {status === "active" && !allDone ? (
            <p className="text-xs text-warn">Η συνδρομή ενεργοποιείται ενώ το checklist παράδοσης δεν έχει ολοκληρωθεί ({done}/{HANDOVER_CHECKLIST_ITEMS.length}).</p>
          ) : null}
        </section>

        <section className="space-y-4">
          <SectionTitle>Domain & hosting</SectionTitle>
          <Field label="Domain" error={err("domainName")} hint="π.χ. taverna-nikos.gr">
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.gr" autoCapitalize="none" spellCheck={false} />
          </Field>
        </section>

        <section className="space-y-3">
          <SectionTitle aside={<span className="tabular text-xs text-ink-400">{done}/{HANDOVER_CHECKLIST_ITEMS.length}</span>}>Checklist παράδοσης</SectionTitle>
          <Meter value={done} max={HANDOVER_CHECKLIST_ITEMS.length} label={`Checklist ${done}/${HANDOVER_CHECKLIST_ITEMS.length}`} />
          <ul className="space-y-1.5">
            {HANDOVER_CHECKLIST_ITEMS.map((item) => (
              <li key={item}>
                <label className="flex cursor-pointer items-center gap-2.5 rounded px-1 py-1 text-sm text-ink-200 hover:bg-ink-800">
                  <Checkbox checked={Boolean(effectiveChecklist[item])} onChange={(e) => toggle(item, e.target.checked)} />
                  <span className={cn(effectiveChecklist[item] && "text-ink-400 line-through decoration-ink-600")}>{HANDOVER_CHECKLIST_LABELS[item]}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <Field label="Σημειώσεις">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
          </Field>
        </section>

        {client.lead ? (
          <section className="text-xs text-ink-400">
            <SectionTitle>Επικοινωνία</SectionTitle>
            <p>{[client.lead.phone, client.lead.email].filter(Boolean).join(" · ") || "—"}</p>
          </section>
        ) : null}
      </div>
    </Drawer>
  );
}
