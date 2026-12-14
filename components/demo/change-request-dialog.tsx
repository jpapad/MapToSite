"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  submitChangeRequestAction,
  type ChangeRequestState,
} from "@/app/d/[slug]/actions";
import {
  CHANGE_REQUEST_TYPES,
  CHANGE_REQUEST_TYPE_LABELS,
} from "@/types/domain";

import { sendDemoEvent } from "./tracking";

/**
 * «Ζήτησε αλλαγές ή ανέβασμα»: κουμπί + modal φόρμας για τον ιδιοκτήτη της επιχείρησης.
 * Σε preview (slug = null) η φόρμα είναι ανενεργή.
 */
export function ChangeRequestDialog({
  slug,
  businessName,
  triggerLabel = "Ζητήστε αλλαγές ή ανέβασμα",
  triggerClassName,
  triggerStyle,
}: {
  slug: string | null;
  businessName: string;
  triggerLabel?: string;
  triggerClassName?: string;
  triggerStyle?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ChangeRequestState, FormData>(
    submitChangeRequestAction,
    { status: "idle" },
  );
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Άνοιγμα από anchor #request (π.χ. CTA με action change_request)
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#request") {
        setOpen(true);
        history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const openDialog = () => {
    setOpen(true);
    if (slug) sendDemoEvent(slug, "change_request_open");
  };

  const input =
    "w-full rounded-[calc(var(--demo-radius)*0.6)] border border-[var(--demo-border)] bg-[var(--demo-bg)] px-3 py-2.5 text-[15px] text-[var(--demo-text)] outline-none focus:border-[var(--demo-accent)]";

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className={triggerClassName}
        style={triggerStyle}
      >
        {triggerLabel}
      </button>
      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        className="m-auto w-[min(560px,calc(100vw-24px))] rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-surface)] p-0 text-[var(--demo-text)] shadow-2xl backdrop:bg-black/60"
      >
        <div className="p-6 sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2
                className="text-2xl font-semibold"
                style={{ fontFamily: "var(--demo-font-heading)" }}
              >
                Σας αρέσει η σελίδα;
              </h2>
              <p className="mt-1 text-sm text-[var(--demo-muted)]">
                Πείτε μας τι θέλετε να αλλάξει για το «{businessName}» ή ζητήστε
                να ανέβει online με δικό σας domain.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Κλείσιμο"
              className="text-xl text-[var(--demo-muted)]"
            >
              ✕
            </button>
          </div>

          {state.status === "success" ? (
            <div className="space-y-4">
              <p className="rounded-[calc(var(--demo-radius)*0.6)] bg-[color-mix(in_srgb,var(--demo-accent)_14%,transparent)] p-4 text-[15px]">
                {state.message}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full rounded-[calc(var(--demo-radius)*0.6)] bg-[var(--demo-accent)] px-4 py-3 font-semibold text-[var(--demo-on-accent)]"
              >
                Κλείσιμο
              </button>
            </div>
          ) : (
            <form action={action} className="space-y-4">
              <input type="hidden" name="slug" value={slug ?? ""} />
              <div className="absolute left-[-9999px]" aria-hidden>
                <label>
                  Website
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </label>
              </div>
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="sr-only">Τύπος αιτήματος</legend>
                {CHANGE_REQUEST_TYPES.map((type, i) => (
                  <label
                    key={type}
                    className="flex cursor-pointer items-center gap-2 rounded-[calc(var(--demo-radius)*0.6)] border border-[var(--demo-border)] px-3 py-2 text-sm has-[:checked]:border-[var(--demo-accent)] has-[:checked]:bg-[color-mix(in_srgb,var(--demo-accent)_10%,transparent)]"
                  >
                    <input
                      type="radio"
                      name="requestType"
                      value={type}
                      defaultChecked={i === 0}
                      className="accent-[var(--demo-accent)]"
                    />
                    {CHANGE_REQUEST_TYPE_LABELS[type]}
                  </label>
                ))}
              </fieldset>
              <div>
                <textarea
                  name="message"
                  required
                  minLength={5}
                  maxLength={4000}
                  rows={4}
                  placeholder="Π.χ. Θέλω να αλλάξει το ωράριο και να μπουν δικές μου φωτογραφίες…"
                  className={input}
                />
                {state.fieldErrors?.message ? (
                  <p className="mt-1 text-sm text-red-600">
                    {state.fieldErrors.message}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  name="name"
                  placeholder="Όνομα"
                  maxLength={120}
                  className={input}
                  autoComplete="name"
                />
                <input
                  name="phone"
                  placeholder="Τηλέφωνο"
                  maxLength={40}
                  className={input}
                  autoComplete="tel"
                  inputMode="tel"
                />
                <input
                  name="email"
                  type="email"
                  placeholder="Email"
                  maxLength={200}
                  className={input}
                  autoComplete="email"
                />
              </div>
              {state.fieldErrors?.phone ? (
                <p className="text-sm text-red-600">
                  {state.fieldErrors.phone}
                </p>
              ) : null}
              {state.status === "error" && state.message ? (
                <p className="text-sm text-red-600">{state.message}</p>
              ) : null}
              <button
                type="submit"
                disabled={pending || !slug}
                className="w-full rounded-[calc(var(--demo-radius)*0.6)] bg-[var(--demo-accent)] px-4 py-3 font-semibold text-[var(--demo-on-accent)] disabled:opacity-60"
              >
                {!slug
                  ? "Διαθέσιμο στη δημοσιευμένη σελίδα"
                  : pending
                    ? "Αποστολή…"
                    : "Αποστολή"}
              </button>
              <p className="text-center text-xs text-[var(--demo-muted)]">
                Τα στοιχεία σας χρησιμοποιούνται μόνο για να επικοινωνήσουμε
                μαζί σας.
              </p>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
