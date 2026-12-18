import "server-only";
import Link from "next/link";
import { saveAgent } from "@/app/(knowledge)/agents/actions";
import { AgentProfileForm } from "@/components/agent-profile-form";
import { profileLimits, runtimes, type Profile as ProfileFields } from "@/lib/agents/profile";
import { levelsFor, moduleInfo, moduleLevels, moduleNames } from "@/lib/agents/modules";
import { collection, collectionTitle } from "@/lib/agents/collections";
import { AgentKey } from "@/components/agent-key";
import type { Agent } from "@/lib/agents/storage";
import type { getAgent } from "@/lib/agents/owner";
import { optionalFields, windows, modes } from "@/lib/agents/policy";
import { HONG_KONG_TIME_ZONE } from "@/lib/calendar";

type Details = Awaited<ReturnType<typeof getAgent>>;
type Query = string | string[] | undefined;

export function StorageWarning() {
  return (
    <p className="notice-banner" role="alert">
      Agent access is unavailable. Reload before making changes.
    </p>
  );
}
export function AgentNotice({ error, notice }: { error: Query; notice?: Query }) {
  const errors: Record<string, string> = {
    secret: "Never store an API key in the profile.",
    name: "Enter an agent name of up to 80 characters.",
    duplicate: "That name is already in use.",
    conflict: "The agent, proposal or record changed. Reload and review before trying again.",
    read_required: "Enable reading before granting updates.",
    outside_window: "This proposal is outside the current date window. Reject it and request a new one.",
    not_found: "The original entry is no longer available. Reject the request.",
  };
  if (error)
    return (
      <p role="alert" className="notice-banner">
        {typeof error === "string" && Object.hasOwn(errors, error)
          ? errors[error]
          : "Could not confirm the change. Review the current settings and try again."}
      </p>
    );
  if (notice === "applied" || notice === "rejected")
    return (
      <p role="status" className="notice-banner">
        {notice === "applied" ? "Change approved and saved." : "Proposal rejected. No change was made."}{" "}
        <a className="agent-back" href="?view=activity">
          View activity
        </a>
        {" · "}
        <Link prefetch={false} className="agent-back" href="/">
          Back to Overview
        </Link>
      </p>
    );
  if (notice === "removed")
    return (
      <p role="status" className="notice-banner">
        Agent deleted. Its key is revoked and its name is available again.
      </p>
    );
  if (notice === "created" || notice === "saved")
    return (
      <p role="status" className="notice-banner">
        {notice === "created"
          ? "Agent created. Choose permissions, check View as, then generate an API key."
          : "Changes saved."}
      </p>
    );
  return null;
}
export function AgentStatus({ agent }: { agent: Agent }) {
  return (
    <span className="agent-status" data-active={agent.active}>
      {!agent.enabled
        ? "Disabled"
        : !agent.has_key
          ? "No key"
          : !agent.expires_at
            ? "Active · Never expires"
            : agent.active
              ? "Active"
              : "Expired"}
    </span>
  );
}
export function DateStamp({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString()}>
      {new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "medium",
        timeZone: HONG_KONG_TIME_ZONE,
      }).format(date)}{" "}
      HKT
    </time>
  );
}
function Context({ agent }: { agent: Agent }) {
  return (
    <>
      <input name="id" type="hidden" value={agent.id} />
      <input name="revision" type="hidden" value={agent.revision} />
    </>
  );
}
function PendingWarning({ agent }: { agent: Agent }) {
  return (
    agent.pending > 0 && (
      <p role="alert">
        Changing permissions, credentials or status will cancel all {agent.pending} pending requests.
      </p>
    )
  );
}

export function Profile({ agent, profile }: { agent: Agent; profile: ProfileFields }) {
  return (
    <section className="knowledge-card agent-panel">
      <h2>Agent profile</h2>
      <p>
        Only you can see these details. Keep passwords, keys and other secrets in a credential manager.
      </p>
      <p>
        Agent ID <code>{agent.id}</code>
      </p>
      <AgentProfileForm>
        <Context agent={agent} />
        <div className="agent-grid">
          <label>
            Agent name
            <input name="name" defaultValue={profile.name} maxLength={profileLimits.name} required />
          </label>
          <label>
            Runs on
            <select name="runtime" defaultValue={profile.runtime}>
              {Object.entries(runtimes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Where to find it
            <input
              name="access_point"
              placeholder="App, workspace or web address"
              defaultValue={profile.access_point}
              maxLength={profileLimits.access_point}
            />
          </label>
          <label>
            Device or cloud host
            <input
              name="host"
              placeholder="Laptop, server or cloud region"
              defaultValue={profile.host}
              maxLength={profileLimits.host}
            />
          </label>
        </div>
        <label>
          Connection method
          <input
            name="connection"
            placeholder="API connector or local integration"
            defaultValue={profile.connection}
            maxLength={profileLimits.connection}
          />
        </label>
        <label>
          Setup notes
          <textarea
            name="setup_notes"
            rows={6}
            defaultValue={profile.setup_notes}
            maxLength={profileLimits.setup_notes}
            placeholder="Where to manage the connection and how to repeat the setup"
          />
        </label>
      </AgentProfileForm>
    </section>
  );
}

export function Permissions({ agent }: { agent: Agent }) {
  const { policy } = agent;
  return (
    <form action={saveAgent} className="agent-stack">
      <Context agent={agent} />
      <section className="knowledge-card agent-panel">
        <h2>Schedule access</h2>
        <p>
          The all-dates view includes past, completed, undated and trial entries, with one record per
          weekly pattern. The date window starts today in Hong Kong and always limits writes and the
          upcoming agenda.
        </p>
        <div className="agent-grid">
          <label>
            Read
            <select name="read" defaultValue={policy.read}>
              <option value="none">No access</option>
              <option value="own">Only entries this agent created</option>
              <option value="window">All eligible entries in the window</option>
              <option value="all">All schedules · Any date</option>
            </select>
          </label>
          <label>
            Date window
            <select name="days" defaultValue={policy.days}>
              {windows.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Today" : "Next " + n + " days"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="agent-stack">
          <legend>Optional fields</legend>
          <p>
            Reads include a reference, type, title and dates. Time and location also control what the
            agent can write. Notes and links may contain private details.
          </p>
          <div className="agent-row">
            {optionalFields.map((field) => (
              <label key={field}>
                <input
                  type="checkbox"
                  name="fields"
                  value={field}
                  defaultChecked={policy.fields.includes(field)}
                />
                {field[0].toUpperCase() + field.slice(1)}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>Schedule changes</h2>
        <p>
          Single-day entries only. Approvals wait for your decision. Allow applies changes immediately.
        </p>
        <div className="agent-grid">
          {(["create", "update"] as const).map((op) => (
            <label key={op}>
              {op === "create" ? "Create" : "Update"}
              <select name={op} defaultValue={policy[op]}>
                {modes.map((mode) => (
                  <option key={mode} value={mode}>
                    {{ deny: "Deny", review: "Require approval", allow: "Allow" }[mode]}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Update scope
            <select name="targets" defaultValue={policy.ownOnly ? "own" : "visible"}>
              <option value="own">Only entries this agent created</option>
              <option value="visible">All eligible entries in the window</option>
            </select>
          </label>
        </div>
        <p>
          Updates require read access and the current revision. Agents cannot mark entries completed.
        </p>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>Other modules</h2>
        <p>
          Each grant covers the whole module as described below. Where available, both write options
          include reading. Agents cannot delete records in any module.
        </p>
        {moduleNames.map((key) => (
          <div className="agent-entry agent-grant-row" key={key}>
            <div>
              <label htmlFor={"grant-" + key}>{moduleInfo[key].label}</label>
              <p id={"scope-" + key}>{moduleInfo[key].scope}</p>
            </div>
            <select
              id={"grant-" + key}
              name={key}
              aria-describedby={"scope-" + key}
              defaultValue={agent.module_access[key]}
            >
              {Object.entries(levelsFor(key)).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ))}
        <PendingWarning agent={agent} />
        <div className="agent-row">
          <button className="agent-button primary" name="operation" value="permissions">
            Save permissions
          </button>
          <a className="agent-button" href="?view=preview">
            Preview saved access
          </a>
        </div>
      </section>
    </form>
  );
}

export function Credentials({ agent }: { agent: Agent }) {
  const base = "/api/v1";
  return (
    <>
      <section className="knowledge-card agent-panel">
        <h2>API key</h2>
        <p>
          Use a separate key for each assistant. Only its digest is stored.{" "}
          {agent.has_key && !agent.expires_at && "This key never expires."}
          {agent.expires_at && (
            <>
              Key expiry · <DateStamp date={agent.expires_at} />
            </>
          )}
        </p>
        <PendingWarning agent={agent} />
        {agent.enabled && <AgentKey id={agent.id} revision={agent.revision} rotate={agent.has_key} />}
        {agent.active && agent.expires_at && (
          <form className="agent-row" action={saveAgent}>
            <Context agent={agent} />
            <label>
              <input type="checkbox" required name="confirm" value="yes" />
              Keep the current key indefinitely
            </label>
            <button className="agent-button" name="operation" value="remove-expiry">
              Remove expiry
            </button>
          </form>
        )}
        {agent.has_key && (
          <form className="agent-row" action={saveAgent}>
            <Context agent={agent} />
            <label>
              <input type="checkbox" required name="confirm" value="yes" />
              Invalidate this key permanently
            </label>
            <button className="agent-button danger" name="operation" value="revoke">
              Revoke key
            </button>
          </form>
        )}
        <form action={saveAgent} className="agent-row">
          <Context agent={agent} />
          <button className="agent-button" name="operation" value={agent.enabled ? "disable" : "enable"}>
            {agent.enabled ? "Disable agent" : "Enable agent"}
          </button>
          <p>Enabling restores an unexpired key. Revoke it to prevent reuse.</p>
        </form>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>Connect an assistant</h2>
        <p>
          Enter the key in its secure credential settings. Use HTTP Bearer authentication on every
          request. Never share your Owner password.
        </p>
        <code>{base}</code>
        <p>
          Check permissions with <code>GET /access</code>. Fetch the authorized OpenAPI description with{" "}
          <code>GET /openapi.json</code>. Both paths use the base URL above.
        </p>
        <p>
          Use a new UUID v4 in the Idempotency-Key header for each write. Keep the same key and body for
          a retry. Check <code>GET /requests/&#123;requestId&#125;</code> for the outcome.
        </p>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>Delete agent</h2>
        <p>
          This permanently removes the profile, revokes the key and cancels pending requests. Saved
          workspace records and audit history remain. Reusing the name creates a new identity.
        </p>
        <form className="agent-row" action={saveAgent}>
          <Context agent={agent} />
          <label>
            <input type="checkbox" required name="confirm" value="yes" />
            Delete {agent.name} permanently
          </label>
          <button className="agent-button danger" name="operation" value="retire">
            Delete agent
          </button>
        </form>
      </section>
    </>
  );
}

export function Pager({ page, more, view }: { page: number; more: boolean; view: string }) {
  return (
    <nav className="agent-row" aria-label="Pages">
      {page > 1 && (
        <a className="agent-button" href={"?view=" + view + "&page=" + (page - 1)}>
          Previous
        </a>
      )}
      <span>Page {page}</span>
      {more && (
        <a className="agent-button" href={"?view=" + view + "&page=" + (page + 1)}>
          Next
        </a>
      )}
    </nav>
  );
}

function FullReadPreview({ result }: { result: Extract<Details["preview"], { complete: true }> }) {
  const snapshot = "collections" in result;
  const path = "start" in result ? "schedules" : "radar";
  const collections = snapshot ? result.collections : { [path]: result };
  const endpoint = snapshot ? "snapshot" : path + "?all=true";
  return (
    <>
      <p>All authorized pages in one response. Select a collection to browse its records by page.</p>
      <div className="agent-row">
        {Object.entries(collections).map(([path, { items }]) => (
          <a
            key={path}
            className="agent-grant agent-back"
            href={"?view=preview&resource=" + encodeURIComponent(path)}
          >
            {path === "schedules" ? "Schedule" : collectionTitle(path)} · {items.length}
          </a>
        ))}
      </div>
      <details>
        <summary>JSON response · GET /{endpoint}</summary>
        <pre>{JSON.stringify(result, null, 2)}</pre>
      </details>
    </>
  );
}

export function Preview({
  data: { preview: result, agent, choices, selected },
  page,
}: {
  data: Details;
  page: number;
}) {
  const preview = result && !("error" in result) && !("complete" in result) ? result : null;
  const spec = selected && preview && !("start" in preview) ? collection(selected) : null;
  const endpoint =
    selected === "agenda" ? "schedules?days=" + agent.policy.days + "&" : (selected ?? "") + "?";
  return (
    <section className="knowledge-card agent-panel">
      <h2>View as {agent.name}</h2>
      {choices.length > 0 && (
        <form method="get" className="agent-create">
          <input type="hidden" name="view" value="preview" />
          <label>
            Visible collection
            <select name="resource" defaultValue={selected}>
              {choices.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="agent-button">Show records</button>
        </form>
      )}
      {preview && (
        <p>
          {spec ? (
            spec.fields ? (
              moduleLevels[agent.module_access[spec.module]]
            ) : (
              "Read only"
            )
          ) : (
            <>
              Schedule · Create{" "}
              {{ allow: "directly", review: "with approval", deny: "denied" }[agent.policy.create]}
              {" · "}Update{" "}
              {{ allow: "directly", review: "with approval", deny: "denied" }[agent.policy.update]}
            </>
          )}{" "}
          · Delete denied
        </p>
      )}
      {!agent.active && <p>Simulation only. This agent has no active key.</p>}
      {result && "error" in result ? (
        <p role="alert">
          The response exceeds 4 MiB. Select an individual collection to read it by page.
        </p>
      ) : result && "complete" in result ? (
        <FullReadPreview result={result} />
      ) : !preview ? (
        <p>No records are visible for this selection.</p>
      ) : (
        <>
          {"start" in preview && (
            <p>
              {preview.start ? (
                <>
                  {preview.start} – {preview.end} · Hong Kong · Excludes completed, undated and trial
                  entries and ranges extending outside the window.
                </>
              ) : (
                "All saved schedules. Select Upcoming agenda for individual occurrences and eligible revisions."
              )}
            </p>
          )}
          {!preview.items.length && <p>No visible entries on this page.</p>}
          {!("start" in preview)
            ? preview.items.map((item) => (
                <article className="agent-entry" key={item.id}>
                  <h3>
                    {String(
                      item.name ||
                        item.service ||
                        item.title ||
                        item.organization ||
                        item.diaryDate ||
                        spec?.label,
                    )}
                  </h3>
                  {Object.entries(item)
                    .filter(([k, v]) => k !== "id" && k !== "revision" && v != null && v !== "")
                    .map(([key, value]) => (
                      <p key={key} className="agent-plain">
                        <strong>{key}</strong>
                        {" · "}
                        {typeof value === "object" ? JSON.stringify(value) : String(value)}
                      </p>
                    ))}
                </article>
              ))
            : preview.items.map((item) => (
                <article className="agent-entry" key={item.id + item.date}>
                  <p>
                    {item.date ?? ("weekdays" in item ? item.weekdays?.join(", ") : "Undated")}{" "}
                    {item.endsOn && "– " + item.endsOn} · {item.kind}{" "}
                    {"revision" in item && "· Editable"}
                    {"startsOn" in item && item.startsOn && " · From " + item.startsOn}{" "}
                    {"status" in item && item.status}
                    {"estimate" in item && item.estimate}
                  </p>
                  <h3>{item.title}</h3>
                  {item.time && <p>{item.time}</p>}
                  {item.location && <p>{item.location}</p>}
                  {!!item.tags?.length && <p>{item.tags.join(" · ")}</p>}
                  {item.notes && <p className="agent-plain">{item.notes}</p>}
                  {item.links?.map((link, i) => (
                    <p key={i}>
                      {link.label} · {link.href}
                    </p>
                  ))}
                </article>
              ))}
          <details>
            <summary>
              JSON response · GET /{endpoint}page={page}
            </summary>
            <pre>{JSON.stringify(preview, null, 2)}</pre>
          </details>
          <Pager
            page={page}
            more={!!preview.nextPage}
            view={"preview&resource=" + encodeURIComponent(selected ?? "")}
          />
        </>
      )}
    </section>
  );
}

export function Approvals({ data: { agent, requests } }: { data: Details }) {
  return (
    <section className="knowledge-card agent-panel">
      <h2>Pending changes</h2>
      {!requests.length && <p>Nothing is waiting for your approval.</p>}
      {requests.map((r) => {
        const moduleChange = r.proposal && "values" in r.proposal ? r.proposal : null;
        const proposed = r.proposal && !("values" in r.proposal) ? r.proposal : null;
        const stale = !!proposed && r.operation === "update" && r.revision !== proposed.revision;
        return (
          <form action={saveAgent} key={r.request_id} className="agent-entry approval-request">
            <Context agent={agent} />
            <input type="hidden" name="requestId" value={r.request_id} />
            <div className="approval-kind">
              {r.operation === "create" ? "Create " : "Update "}
              {moduleChange ? collectionTitle(r.resource) : "a schedule entry"} · {agent.name}
            </div>
            {(moduleChange?.target || r.title || proposed?.title) && (
              <h3>{moduleChange?.target || r.title || proposed?.title}</h3>
            )}
            {moduleChange ? (
              <div className="agent-stack">
                {Object.entries(moduleChange.values)
                  .filter(([k]) => k !== "revision")
                  .map(([key, value]) => (
                    <div className="agent-plain" key={key}>
                      <strong>{key}</strong>
                      <p>{value === null || value === "" ? "Empty" : String(value)}</p>
                    </div>
                  ))}
                <details>
                  <summary>Proposed JSON</summary>
                  <pre>{JSON.stringify(moduleChange.values, null, 2)}</pre>
                </details>
              </div>
            ) : (
              <dl className="approval-fields">
                {(["title", "date", "time", "location"] as const).map(
                  (field) =>
                    proposed?.[field] !== undefined &&
                    (field !== "title" || r.operation === "update") && (
                      <div key={field}>
                        <dt>{field}</dt>
                        <dd>
                          {r.operation === "update" && <>{r[field] || "Empty"} → </>}
                          {proposed[field] || "Empty"}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
            )}
            <details>
              <summary>
                Request details · <DateStamp date={r.created_at} />
              </summary>
              <p>Request ID · {r.request_id}</p>
            </details>
            {stale && <p role="alert">The original has changed. Reject this stale proposal.</p>}
            {!agent.active && <p>Approval requires an active key.</p>}
            <div className="agent-row">
              <button className="agent-button" name="operation" value="reject">
                Reject
              </button>
              <button
                className="agent-button primary"
                name="operation"
                value="approve"
                disabled={stale || !agent.active}
              >
                Approve change
              </button>
            </div>
          </form>
        );
      })}
    </section>
  );
}
