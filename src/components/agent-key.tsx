"use client";

import { useState, useTransition } from "react";
import { issueKey } from "@/app/(knowledge)/agents/actions";

export function AgentKey({ id, revision, rotate }: { id: string; revision: number; rotate: boolean }) {
  const [busy, start] = useTransition();
  const [key, setKey] = useState("");
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  if (key)
    return (
      <div className="agent-stack" role="status">
        <strong>Save your new key now</strong>
        <p>It will disappear when you leave this page. Store it in the agent’s credential manager.</p>
        <input
          aria-label="New API key"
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
                document.querySelector<HTMLInputElement>('input[aria-label="New API key"]')?.select();
              }
            }}
          >
            {copied ? "Copied" : "Copy key"}
          </button>
          <a className="agent-button primary" href={"/agents/" + id + "?view=credentials"}>
            Done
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
        Key lifetime
        <select name="lifetime" defaultValue="30">
          {[7, 30, 90, 365].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
          <option value="never">Never expires</option>
        </select>
      </label>
      <p>A key without an expiry works until you disable the agent, rotate the key or revoke access.</p>
      {rotate && (
        <label>
          <input type="checkbox" name="confirm" required value="yes" /> Replace the current key immediately
        </label>
      )}
      <div>
        <button className="agent-button primary" disabled={busy || error}>
          {busy ? "Issuing…" : rotate ? "Rotate key" : "Generate key"}
        </button>
      </div>
      {error && (
        <p role="alert">Could not confirm issuance. Reload and check the key status before retrying.</p>
      )}
    </form>
  );
}
