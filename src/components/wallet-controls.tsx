"use client";

import { beginSubmission } from "@/lib/form-submission";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { submitWalletAction } from "@/app/(knowledge)/wallet/actions";

const errors: Record<string,string> = {
  "invalid-input": "Check the required fields, amount and currency, date, and HTTP(S) link.",
  conflict: "This record changed in another view. Your input is still here; copy it before refreshing.",
  "not-found": "This record or its parent no longer exists.",
  "storage-unavailable": "We couldn’t confirm the change. Your input is still here. Check the list before retrying.",
};

const submitCopy = {
  membership: {
    save: "Save membership",
    title: "Delete this membership?",
    description: "This removes the saved membership and its points balance. Linked benefits stay in Benefits & Offers. Your account with the provider stays open.",
  },
  topup: {
    save: "Save record",
    title: "Delete this record?",
    description: "This permanently removes this account record. The current account balance stays unchanged.",
  },
  account: {
    save: "Save account",
    title: "Delete this account?",
    description: "This permanently removes the account and all its records. It does not close the account with the provider.",
  },
  history: {
    save: "Save record",
    title: "Delete this history record?",
    description: "This permanently removes this history record. It does not change the current subscription details.",
  },
  subscription: {
    save: "Save subscription",
    title: "Delete this subscription?",
    description: "This permanently removes the subscription and all its history. It does not cancel your subscription with the service.",
  },
};

// Enhance server-rendered fields in their own form. No saved record is passed
// into this client component or persisted in browser storage.
export function WalletSubmit({deleting = false, history = false, account = false, topup = false, membership = false}:{deleting?:boolean;history?:boolean;account?:boolean;topup?:boolean;membership?:boolean}) {
  const copy = submitCopy[membership ? "membership" : topup ? "topup" : account ? "account" : history ? "history" : "subscription"];
  const dialogTitle = useId();
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const busy = useRef(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [navigating, setNavigating] = useState(false);
  const [ready, setReady] = useState(false);
  const resolve = useRef<((answer:boolean)=>void)|null>(null);
  function answer(approved:boolean) {
    dialog.current?.close();
    resolve.current?.(approved);
    resolve.current = null;
  }
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  useEffect(() => {
    const form = button.current?.form;
    if (!form) return;
    const renewal = form.querySelector<HTMLSelectElement>("[name=auto_renew]");
    const date = form.querySelector<HTMLInputElement>("[name=date]");
    const dateKind = form.querySelector<HTMLInputElement>("[name=date_kind]");
    const dateLabel = form.querySelector<HTMLElement>("[data-date-label]");
    const dateHelp = form.querySelector<HTMLElement>("[data-date-help]");
    const cycle = form.querySelector<HTMLSelectElement>("[name=cycle]");
    const syncCycle = () => form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(".wallet-custom-cycle input, .wallet-custom-cycle select").forEach(field => {field.disabled = cycle?.value !== "custom";});
    syncCycle();
    const recordType = form.querySelector<HTMLSelectElement>("[name=record_type]");
    const syncRecord = (clear = false) => {
      if (!recordType) return;
      const type = recordType.value;
      const amount = form.querySelector<HTMLInputElement>("[name=amount]");
      const credited = form.querySelector<HTMLInputElement>("[name=credited]");
      const balance = form.querySelector<HTMLInputElement>("[name=balance_after]");
      const currency = form.querySelector<HTMLInputElement>("[name=currency]");
      const description = form.querySelector<HTMLInputElement>("[name=description]");
      if (clear) for (const input of [amount,credited,balance]) if (input) input.value = "";
      const amountRegion = form.querySelector<HTMLElement>("[data-record-amount]");
      const creditRegion = form.querySelector<HTMLElement>("[data-record-credit]");
      if (amountRegion) amountRegion.hidden = type === "check";
      if (creditRegion) creditRegion.hidden = type !== "topup";
      if (amount) {
        amount.disabled = type === "check";
        amount.required = type === "topup" || type === "spending";
        const label = amount.closest("label")?.querySelector("span");
        if (label) label.textContent = type === "topup" ? "Amount paid *" : type === "spending" ? "Amount spent *" : "Amount";
      }
      if (credited) credited.disabled = type !== "topup";
      if (balance) {
        balance.required = type === "check";
        const label = balance.closest("label")?.querySelector("span");
        if (label) label.textContent = type === "check" ? "Observed balance *" : "Balance after";
      }
      if (currency) {
        currency.required = type !== "other";
        const label = currency.closest("label")?.querySelector("span");
        if (label) label.textContent = type === "other" ? "Currency" : "Currency *";
      }
      if (description) description.required = type === "other";
      const descriptionLabel = form.querySelector<HTMLElement>("[data-record-description-label]");
      if (descriptionLabel) descriptionLabel.textContent = type === "other" ? "Description *" : "Description";
    };
    syncRecord();
    const change = (event:Event) => {
      if (event.target === recordType) syncRecord(true);
      if (event.target === cycle) syncCycle();
      if (!renewal || event.target !== renewal || !date || !dateKind || !dateLabel || !dateHelp) return;
      date.value = "";
      dateKind.value = renewal.value;
      dateLabel.textContent = renewal.value === "yes" ? "Next billing date" : "Service end date";
      dateHelp.textContent = renewal.value === "yes" ? "The next expected charge. Update this date manually after billing." : renewal.value === "no" ? "The last day you can use this subscription, including this date." : "If known, record the current service end date. This does not imply that auto-renew is off.";
    };
    const submit = async (event:SubmitEvent) => {
      event.preventDefault();
      if (busy.current) return;
      busy.current = true;
      if (deleting) {
        const approved = await new Promise<boolean>(done => {resolve.current = done; dialog.current?.showModal();});
        if (!approved) { busy.current = false; return; }
      }
      const { data, unlock } = beginSubmission(form, true);
      if (deleting) data.set("confirm_delete", "yes");
      setError("");
      start(async () => {
        let leaving = false;
        try {
          const result = await submitWalletAction(data);
          if (result.location) {
            leaving = true;
            setNavigating(true);
            window.location.assign(result.location);
          }
          else if (membership && result.error === "invalid-input") setError("Check the program name, points, dates and website URL. Use an HTTP(S) address without login details.");
          else setError(topup && result.error === "conflict" ? "The record changed, or the balance update has an older date or a different currency. Your input is still here; review it before retrying." : errors[result.error || ""] || errors["storage-unavailable"]);
        } catch {
          setError(leaving ? "Saved. Reopen Wallet to see your changes." : errors["storage-unavailable"]);
        }
        finally { if (!leaving) { unlock(); busy.current = false; } }
      });
    };
    form.addEventListener("change", change);
    form.addEventListener("submit", submit);
    setReady(true);
    return () => { form.removeEventListener("change", change); form.removeEventListener("submit", submit); };
  }, [deleting, topup, membership]);
  return <div className="wallet-submit">
    {deleting ? <dialog ref={dialog} className="quant-dialog" aria-labelledby={dialogTitle} onCancel={event=>{event.preventDefault();answer(false);}}>
      <h2 id={dialogTitle}>{copy.title}</h2>
      <p className="diary-field-help">{copy.description}</p>
      <div className="wallet-actions"><button type="button" className="diary-button diary-button-secondary" onClick={()=>answer(false)}>Cancel deletion</button><button type="button" className="diary-button diary-button-primary" onClick={()=>answer(true)}>Delete permanently</button></div>
    </dialog> : null}
    {error ? <p ref={errorRef} tabIndex={-1} role="alert" className="diary-inline-error">{error}</p> : null}
    <button ref={button} type="submit" className={`diary-button diary-button-${deleting ? "secondary" : "primary"}`} disabled={!ready || pending || navigating} aria-busy={pending || navigating}>{navigating ? "Saved. Opening…" : pending ? "Saving…" : deleting ? "Delete" : copy.save}</button>
    {navigating ? <p className="diary-field-help" role="status">Saved. Opening the updated page…</p> : null}
    <noscript><p>Enable JavaScript to save changes and confirm date changes or deletion.</p></noscript>
  </div>;
}
