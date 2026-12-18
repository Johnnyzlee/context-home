"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { issueKey } from "@/app/(knowledge)/agents/actions";

export function AgentKey({ id, revision, rotate }: { id: string; revision: number; rotate: boolean }) {
  const tr = useTranslations();
  const [busy, start] = useTransition();
  const [key, setKey] = useState("");
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  if (key)
    return (
      <div className="agent-stack" role="status">
        <strong>{tr("Save your new key now")}</strong>
        <p>{tr("It will disappear when you leave this page. Store it in the agent’s credential manager.")}</p>
        <input
          data-issued-key=""
          aria-label={tr("New API key")}
          value={key}
          readOnly
          autoComplete="off"
          onFocus={(e) => e.target.select()}
        />
        <div className="agent-row">
          <button
            type="button"
            className="agent-button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(key);
                setCopied(true);
              } catch {
                setCopied(false);
                document.querySelector<HTMLInputElement>("input[data-issued-key]")?.select();
              }
            }}
          >
            {copied ? tr("Copied") : tr("Copy key")}
          </button>
          <a className="agent-button primary" href={"/agents/" + id + "?view=credentials"}>
            {tr("Done")}
          </a>
        </div>
      </div>
    );
  return (
    <form
      className="agent-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => {
          try {
            const result = await issueKey(data);
            if (result.secret) {
              setKey(result.secret);
              return;
            }
          } catch {}
          setError(true);
        });
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <label>
        {tr("Key lifetime")}
        <select name="lifetime" defaultValue="30">
          {[7, 30, 90, 365].map((n) => (
            <option key={n} value={n}>
              {n} {tr("days")}
            </option>
          ))}
          <option value="never">{tr("Never expires")}</option>
        </select>
      </label>
      <p>
        {tr("A key without an expiry works until you disable the agent, rotate the key or revoke access.")}
      </p>
      {rotate && (
        <label>
          <input type="checkbox" name="confirm" required value="yes" />{" "}
          {tr("Replace the current key immediately")}
        </label>
      )}
      <div>
        <button className="agent-button primary" disabled={busy || error}>
          {busy ? tr("Issuing…") : rotate ? tr("Rotate key") : tr("Generate key")}
        </button>
      </div>
      {error && (
        <p role="alert">
          {tr("Could not confirm issuance. Reload and check the key status before retrying.")}
        </p>
      )}
    </form>
  );
}
