"use client";
import { useTranslations } from "@/lib/i18n/client";

import { beginSubmission } from "@/lib/form-submission";
import {
  billingCycleDates,
  billingCycleValues,
  dueCycleDate,
  dueCycleValues,
  type BillingCycle,
} from "@/lib/wallet-billing-cycle";
import { billMonthFromInput } from "@/lib/wallet-bill-view";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { billFieldErrors, type BillFieldErrors } from "@/lib/wallet-card-format";
import { useRepaymentFeedback } from "@/components/wallet-card-feedback";
import { submitBenefitAction } from "@/app/(knowledge)/wallet/benefits/actions";
import { submitCardAction } from "@/app/(knowledge)/wallet/cards/actions";
export function CardSubmit({
  kind,
  deleting = false,
  markPaid = false,
  standaloneBenefit = false,
}: {
  kind: "card" | "bill" | "benefit" | "repayment";
  deleting?: boolean;
  markPaid?: boolean;
  standaloneBenefit?: boolean;
}) {
  const tr = useTranslations();
  const button = useRef<HTMLButtonElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    resolve = useRef<((answer: boolean) => void) | null>(null),
    busy = useRef(false),
    errorRef = useRef<HTMLParagraphElement>(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [navigating, setNavigating] = useState(false);
  const titleId = useId();
  const repaymentRecorded = useRepaymentFeedback(markPaid);
  function answer(value: boolean) {
    dialog.current?.close();
    resolve.current?.(value);
    resolve.current = null;
  }
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    const form = button.current?.form;
    if (!form) return;
    const validity = form.querySelector<HTMLSelectElement>('[name="validity"]'),
      registration = form.querySelector<HTMLSelectElement>('[name="registration"]');
    const syncCycle = () => {
      const mode = form.querySelector<HTMLSelectElement>('[name="date_mode"]');
      const automatic = mode?.value === "cycle";
      let dates: ReturnType<typeof billingCycleDates> | undefined;
      if (automatic) {
        const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
        const cycle = Object.fromEntries(
          [
            "period_start_day",
            "period_end_day",
            "period_end_month_offset",
            "usual_statement_day",
            "statement_month_offset",
          ].map((name) => [name, Number(values[`cycle_${name}`])]),
        ) as BillingCycle;
        try {
          dates = billingCycleDates(billMonthFromInput(values), cycle);
        } catch {
          dates = undefined;
        }
      }
      const dueMode = form.querySelector<HTMLSelectElement>('[name="due_date_mode"]');
      const due = form.querySelector<HTMLInputElement>('[name="due_on"]');
      if (dueMode && due) {
        due.readOnly = dueMode.value === "cycle";
        if (due.readOnly) {
          const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
          try {
            due.value = dueCycleDate(billMonthFromInput(values), {
              usual_due_day: Number(values.cycle_usual_due_day),
              due_month_offset: Number(values.cycle_due_month_offset),
            });
          } catch {
            due.value = "";
          }
        }
      }
      for (const name of ["period_starts_on", "period_ends_on", "issued_on"] as const) {
        const field = form.querySelector<HTMLInputElement>(`[name="${name}"]`);
        if (field) {
          field.readOnly = automatic;
          if (automatic) field.value = dates?.[name] ?? "";
        }
      }
    };
    const sync = () => {
      syncCycle();
      const end = form.querySelector<HTMLInputElement>('[name="ends_on"]'),
        date = form.querySelector<HTMLInputElement>('[name="registered_on"]'),
        deadline = form.querySelector<HTMLInputElement>('[name="register_by"]');
      if (end) {
        end.disabled = validity?.value === "permanent";
        if (end.disabled) end.value = "";
      }
      if (date) {
        date.disabled = registration?.value !== "registered";
        if (date.disabled) date.value = "";
      }
      if (deadline) {
        deadline.disabled = registration?.value === "unnecessary";
        if (deadline.disabled) deadline.value = "";
      }
    };
    sync();
    const isBill = form.querySelector<HTMLInputElement>('[name="operation"]')?.value === "save-bill";
    let attempted = false,
      monthTouched = false;
    const validateBill = (): BillFieldErrors => {
      const values: Record<string, string> = {};
      for (const [name, value] of new FormData(form)) if (typeof value === "string") values[name] = value;
      const errors = billFieldErrors(values);
      for (const field of form.querySelectorAll<HTMLInputElement>('input[type="date"]')) {
        if (field.validity.badInput)
          errors[field.name as keyof BillFieldErrors] = tr(
            "Enter a complete, valid date including day, month and year.",
          );
      }
      return errors;
    };
    const showBillErrors = (errors: BillFieldErrors, focus = false) => {
      let first: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null = null;
      for (const slot of form.querySelectorAll<HTMLElement>("[data-card-field-error]")) {
        const name = slot.dataset.cardFieldError as keyof BillFieldErrors;
        const field = form.elements.namedItem(name === "bill_month" ? "bill_year" : name);
        const message = errors[name];
        slot.textContent = message ?? "";
        slot.hidden = !message;
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLTextAreaElement ||
          field instanceof HTMLSelectElement
        ) {
          if (message) {
            field.setAttribute("aria-invalid", "true");
            first ??= field;
          } else field.removeAttribute("aria-invalid");
        }
      }
      if (focus) first?.focus();
    };
    const input = () => {
      if (isBill && (attempted || monthTouched)) {
        const errors = validateBill();
        showBillErrors(attempted ? errors : { bill_month: errors.bill_month });
      }
    };
    const blur = (event: FocusEvent) => {
      if (isBill && event.target instanceof HTMLInputElement && event.target.name === "bill_month") {
        monthTouched = true;
        input();
      }
    };
    const submit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (busy.current) return;
      if (kind === "card" && !deleting) {
        try {
          const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
          billingCycleValues(values);
          dueCycleValues(values);
        } catch {
          setError(
            tr(
              "Complete all five statement-cycle fields, or clear the cycle. A due-month rule needs a repayment day. Use days 1–31 and keep the spending end, statement and due date in chronological order.",
            ),
          );
          return;
        }
      }
      if (isBill) {
        attempted = true;
        const errors = validateBill();
        showBillErrors(errors, true);
        if (Object.keys(errors).length) {
          setError("");
          return;
        }
      }
      busy.current = true;
      if (deleting) {
        const approved = await new Promise<boolean>((done) => {
          resolve.current = done;
          dialog.current?.showModal();
        });
        if (!approved) {
          busy.current = false;
          return;
        }
      }
      const { data, unlock } = beginSubmission(form, true);
      if (deleting) data.set("confirm_delete", "yes");
      setError("");
      start(async () => {
        let leaving = false;
        try {
          const result = await (standaloneBenefit ? submitBenefitAction : submitCardAction)(data);
          if (result.location) {
            if (markPaid) repaymentRecorded();
            else {
              leaving = true;
              setNavigating(true);
              window.location.assign(result.location);
            }
          } else if (result.fieldErrors) {
            setError("");
            showBillErrors(result.fieldErrors, true);
          } else
            setError(
              result.error === "conflict"
                ? standaloneBenefit
                  ? tr("This benefit or linked account changed. Refresh before retrying.")
                  : tr(
                      "This credit account or a related record changed. Refresh before retrying. A bill with repayments must keep its currency, and a card with bills must stay a credit card or credit account.",
                    )
                : result.error === "invalid-input"
                  ? tr("Check required fields, dates, currency and amounts. Your input is still here.")
                  : tr(
                      "We couldn’t confirm the change. Your input is still here. Check the list before retrying.",
                    ),
            );
        } catch {
          setError(
            leaving
              ? tr("Saved. Reopen Wallet to see your changes.")
              : tr(
                  "We couldn’t confirm the change. Your input is still here. Check the list before retrying.",
                ),
          );
        } finally {
          if (!leaving) {
            unlock();
            busy.current = false;
          }
        }
      });
    };
    form.addEventListener("input", input);
    form.addEventListener("focusout", blur);
    form.addEventListener("change", sync);
    form.addEventListener("submit", submit);
    setReady(true);
    return () => {
      form.removeEventListener("input", input);
      form.removeEventListener("focusout", blur);
      form.removeEventListener("change", sync);
      form.removeEventListener("submit", submit);
      resolve.current?.(false);
    };
  }, [tr, deleting, kind, markPaid, standaloneBenefit, repaymentRecorded]);
  return (
    <div className="wallet-submit">
      {deleting ? (
        <dialog
          ref={dialog}
          className="quant-dialog"
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            answer(false);
          }}
        >
          <h2 id={titleId}>
            {tr("Delete this")} {kind === "card" ? tr("credit account") : tr(kind)}?
          </h2>
          <p className="diary-field-help">
            {kind === "card"
              ? tr(
                  "This permanently removes this credit account, its bills and repayments. Linked benefits remain in Benefits & Offers without this account association. It does not close the bank account or cancel the card.",
                )
              : kind === "bill"
                ? tr("This permanently removes this bill and its repayments.")
                : kind === "repayment"
                  ? tr(
                      "This removes the recorded repayment and recalculates the bill's remaining amount. It does not reverse a bank payment.",
                    )
                  : tr("This permanently removes this benefit record.")}
          </p>
          <div className="wallet-actions">
            <button
              className="diary-button diary-button-secondary"
              type="button"
              onClick={() => answer(false)}
            >
              {tr("Cancel deletion")}
            </button>
            <button className="diary-button diary-button-primary" type="button" onClick={() => answer(true)}>
              {tr("Delete permanently")}
            </button>
          </div>
        </dialog>
      ) : null}
      {error ? (
        <p className="diary-inline-error" role="alert" tabIndex={-1} ref={errorRef}>
          {tr(error)}
        </p>
      ) : null}
      <button
        ref={button}
        className={`diary-button diary-button-${deleting || markPaid ? "secondary" : "primary"}`}
        type="submit"
        disabled={!ready || pending || navigating}
        aria-busy={pending || navigating}
        title={markPaid ? tr("Record the outstanding amount as paid today (Hong Kong date).") : undefined}
      >
        {navigating
          ? tr("Saved. Opening…")
          : pending
            ? tr("Saving…")
            : deleting
              ? tr("Delete")
              : markPaid
                ? tr("Mark as paid")
                : tr("Save") + (tr.zh ? "" : " ") + (kind === "card" ? tr("credit account") : tr(kind))}
      </button>
      {navigating ? (
        <p className="diary-field-help" role="status">
          {tr("Saved. Opening the updated page…")}
        </p>
      ) : null}
      <noscript>
        <p>{tr("Enable JavaScript to save changes and confirm deletion.")}</p>
      </noscript>
    </div>
  );
}
