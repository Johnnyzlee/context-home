import "server-only";
import { useTranslations } from "@/lib/i18n/server";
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
  const tr = useTranslations();
  return (
    <p className="notice-banner" role="alert">
      {tr("Agent access is unavailable. Reload before making changes.")}
    </p>
  );
}
export function AgentNotice({ error, notice }: { error: Query; notice?: Query }) {
  const tr = useTranslations();
  const errors: Record<string, string> = {
    secret: tr("Never store an API key in the profile."),
    name: "Enter an agent name of up to 80 characters.",
    duplicate: tr("That name is already in use."),
    conflict: tr("The agent, proposal or record changed. Reload and review before trying again."),
    read_required: tr("Enable reading before granting updates."),
    outside_window: tr("This proposal is outside the current date window. Reject it and request a new one."),
    not_found: tr("The original entry is no longer available. Reject the request."),
  };
  if (error)
    return (
      <p role="alert" className="notice-banner">
        {typeof error === "string" && Object.hasOwn(errors, error)
          ? errors[error]
          : tr("Could not confirm the change. Review the current settings and try again.")}
      </p>
    );
  if (notice === "applied" || notice === "rejected")
    return (
      <p role="status" className="notice-banner">
        {notice === "applied"
          ? tr("Change approved and saved.")
          : tr("Proposal rejected. No change was made.")}{" "}
        <a className="agent-back" href="?view=activity">
          {tr("View activity")}
        </a>
        {" · "}
        <Link prefetch={false} className="agent-back" href="/">
          {tr("Back to Overview")}
        </Link>
      </p>
    );
  if (notice === "removed")
    return (
      <p role="status" className="notice-banner">
        {tr("Agent deleted. Its key is revoked and its name is available again.")}
      </p>
    );
  if (notice === "created" || notice === "saved")
    return (
      <p role="status" className="notice-banner">
        {notice === "created"
          ? tr("Agent created. Choose permissions, check View as, then generate an API key.")
          : tr("Changes saved.")}
      </p>
    );
  return null;
}
export function AgentStatus({ agent }: { agent: Agent }) {
  const tr = useTranslations();
  return (
    <span className="agent-status" data-active={agent.active}>
      {!agent.enabled
        ? tr("Disabled")
        : !agent.has_key
          ? tr("No key")
          : !agent.expires_at
            ? tr("Active · Never expires")
            : agent.active
              ? tr.zh
                ? "已启用"
                : "Active"
              : tr("Expired")}
    </span>
  );
}
export function DateStamp({ date }: { date: Date }) {
  const tr = useTranslations();
  return (
    <time dateTime={date.toISOString()}>
      {new Intl.DateTimeFormat(tr.zh ? "zh-CN" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "medium",
        timeZone: HONG_KONG_TIME_ZONE,
      }).format(date)}{" "}
      {tr("HKT")}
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
  const tr = useTranslations();
  return (
    agent.pending > 0 && (
      <p role="alert">
        {tr("Changing permissions, credentials or status will cancel all")} {agent.pending}{" "}
        {tr("pending requests.")}
      </p>
    )
  );
}

export function Profile({ agent, profile }: { agent: Agent; profile: ProfileFields }) {
  const tr = useTranslations();
  return (
    <section className="knowledge-card agent-panel">
      <h2>{tr("Agent profile")}</h2>
      <p>
        {tr(
          "Only you can see these details. Keep passwords, keys and other secrets in a credential manager.",
        )}
      </p>
      <p>
        {tr("Agent ID")} <code>{agent.id}</code>
      </p>
      <AgentProfileForm>
        <Context agent={agent} />
        <div className="agent-grid">
          <label>
            {tr("Agent name")}
            <input name="name" defaultValue={profile.name} maxLength={profileLimits.name} required />
          </label>
          <label>
            {tr("Runs on")}
            <select name="runtime" defaultValue={profile.runtime}>
              {Object.entries(runtimes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label.split(" · ").map(tr).join(" · ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr("Where to find it")}
            <input
              name="access_point"
              placeholder={tr("App, workspace or web address")}
              defaultValue={profile.access_point}
              maxLength={profileLimits.access_point}
            />
          </label>
          <label>
            {tr("Device or cloud host")}
            <input
              name="host"
              placeholder={tr("Laptop, server or cloud region")}
              defaultValue={profile.host}
              maxLength={profileLimits.host}
            />
          </label>
        </div>
        <label>
          {tr("Connection method")}
          <input
            name="connection"
            placeholder={tr("API connector or local integration")}
            defaultValue={profile.connection}
            maxLength={profileLimits.connection}
          />
        </label>
        <label>
          {tr("Setup notes")}
          <textarea
            name="setup_notes"
            rows={6}
            defaultValue={profile.setup_notes}
            maxLength={profileLimits.setup_notes}
            placeholder={tr("Where to manage the connection and how to repeat the setup")}
          />
        </label>
      </AgentProfileForm>
    </section>
  );
}

export function Permissions({ agent }: { agent: Agent }) {
  const tr = useTranslations();
  const { policy } = agent;
  return (
    <form action={saveAgent} className="agent-stack">
      <Context agent={agent} />
      <section className="knowledge-card agent-panel">
        <h2>{tr("Schedule access")}</h2>
        <p>
          {tr(
            "The all-dates view includes past, completed, undated and trial entries, with one record per weekly pattern. The date window starts today in Hong Kong and always limits writes and the upcoming agenda.",
          )}
        </p>
        <div className="agent-grid">
          <label>
            {tr("Read")}
            <select name="read" defaultValue={policy.read}>
              <option value="none">{tr("No access")}</option>
              <option value="own">{tr("Only entries this agent created")}</option>
              <option value="window">{tr("All eligible entries in the window")}</option>
              <option value="all">{tr("All schedules · Any date")}</option>
            </select>
          </label>
          <label>
            {tr("Date window")}
            <select name="days" defaultValue={policy.days}>
              {windows.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? tr("Today") : tr.zh ? `未来 ${n} 天` : `Next ${n} days`}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="agent-stack">
          <legend>{tr("Optional fields")}</legend>
          <p>
            {tr(
              "Reads include a reference, type, title and dates. Time and location also control what the agent can write. Notes and links may contain private details.",
            )}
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
                {tr(field[0].toUpperCase() + field.slice(1))}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>{tr("Schedule changes")}</h2>
        <p>
          {tr(
            "Single-day entries only. Approvals wait for your decision. Allow applies changes immediately.",
          )}
        </p>
        <div className="agent-grid">
          {(["create", "update"] as const).map((op) => (
            <label key={op}>
              {op === "create" ? tr("Create") : tr("Update")}
              <select name={op} defaultValue={policy[op]}>
                {modes.map((mode) => (
                  <option key={mode} value={mode}>
                    {{ deny: tr("Deny"), review: tr("Require approval"), allow: tr("Allow") }[mode]}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {tr("Update scope")}
            <select name="targets" defaultValue={policy.ownOnly ? "own" : "visible"}>
              <option value="own">{tr("Only entries this agent created")}</option>
              <option value="visible">{tr("All eligible entries in the window")}</option>
            </select>
          </label>
        </div>
        <p>
          {tr("Updates require read access and the current revision. Agents cannot mark entries completed.")}
        </p>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>{tr("Other modules")}</h2>
        <p>
          {tr(
            "Each grant covers the whole module as described below. Where available, both write options include reading. Agents cannot delete records in any module.",
          )}
        </p>
        {moduleNames.map((key) => (
          <div className="agent-entry agent-grant-row" key={key}>
            <div>
              <label htmlFor={"grant-" + key}>{tr(moduleInfo[key].label)}</label>
              <p id={"scope-" + key}>{tr(moduleInfo[key].scope)}</p>
            </div>
            <select
              id={"grant-" + key}
              name={key}
              aria-describedby={"scope-" + key}
              defaultValue={agent.module_access[key]}
            >
              {Object.entries(levelsFor(key)).map(([value, label]) => (
                <option key={value} value={value}>
                  {label.split(" · ").map(tr).join(" · ")}
                </option>
              ))}
            </select>
          </div>
        ))}
        <PendingWarning agent={agent} />
        <div className="agent-row">
          <button className="agent-button primary" name="operation" value="permissions">
            {tr("Save permissions")}
          </button>
          <a className="agent-button" href="?view=preview">
            {tr("Preview saved access")}
          </a>
        </div>
      </section>
    </form>
  );
}

export function Credentials({ agent }: { agent: Agent }) {
  const tr = useTranslations();
  const base = "/api/v1";
  return (
    <>
      <section className="knowledge-card agent-panel">
        <h2>{tr("API key")}</h2>
        <p>
          {tr("Use a separate key for each assistant. Only its digest is stored.")}{" "}
          {agent.has_key && !agent.expires_at && tr("This key never expires.")}
          {agent.expires_at && (
            <>
              {tr("Key expiry ·")} <DateStamp date={agent.expires_at} />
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
              {tr("Keep the current key indefinitely")}
            </label>
            <button className="agent-button" name="operation" value="remove-expiry">
              {tr("Remove expiry")}
            </button>
          </form>
        )}
        {agent.has_key && (
          <form className="agent-row" action={saveAgent}>
            <Context agent={agent} />
            <label>
              <input type="checkbox" required name="confirm" value="yes" />
              {tr("Invalidate this key permanently")}
            </label>
            <button className="agent-button danger" name="operation" value="revoke">
              {tr("Revoke key")}
            </button>
          </form>
        )}
        <form action={saveAgent} className="agent-row">
          <Context agent={agent} />
          <button className="agent-button" name="operation" value={agent.enabled ? "disable" : "enable"}>
            {agent.enabled ? tr("Disable agent") : tr("Enable agent")}
          </button>
          <p>{tr("Enabling restores an unexpired key. Revoke it to prevent reuse.")}</p>
        </form>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>{tr("Connect an assistant")}</h2>
        <p>
          {tr(
            "Enter the key in its secure credential settings. Use HTTP Bearer authentication on every request. Never share your Owner password.",
          )}
        </p>
        <code>{base}</code>
        <p>
          {tr("Check permissions with")} <code>GET /access</code>
          {tr(". Fetch the authorized OpenAPI description with")} <code>GET /openapi.json</code>
          {tr(". Both paths use the base URL above.")}
        </p>
        <p>
          {tr(
            "Use a new UUID v4 in the Idempotency-Key header for each write. Keep the same key and body for a retry. Check",
          )}{" "}
          <code>GET /requests/&#123;requestId&#125;</code> {tr("for the outcome.")}
        </p>
      </section>
      <section className="knowledge-card agent-panel">
        <h2>{tr("Delete agent")}</h2>
        <p>
          {tr(
            "This permanently removes the profile, revokes the key and cancels pending requests. Saved workspace records and audit history remain. Reusing the name creates a new identity.",
          )}
        </p>
        <form className="agent-row" action={saveAgent}>
          <Context agent={agent} />
          <label>
            <input type="checkbox" required name="confirm" value="yes" />
            {tr("Delete")} {agent.name} {tr("permanently")}
          </label>
          <button className="agent-button danger" name="operation" value="retire">
            {tr("Delete agent")}
          </button>
        </form>
      </section>
    </>
  );
}

export function Pager({ page, more, view }: { page: number; more: boolean; view: string }) {
  const tr = useTranslations();
  return (
    <nav className="agent-row" aria-label={tr("Pages")}>
      {page > 1 && (
        <a className="agent-button" href={"?view=" + view + "&page=" + (page - 1)}>
          {tr("Previous")}
        </a>
      )}
      <span>
        {tr("Page")} {page}
      </span>
      {more && (
        <a className="agent-button" href={"?view=" + view + "&page=" + (page + 1)}>
          {tr("Next")}
        </a>
      )}
    </nav>
  );
}

function FullReadPreview({ result }: { result: Extract<Details["preview"], { complete: true }> }) {
  const tr = useTranslations();
  const snapshot = "collections" in result;
  const path = "start" in result ? "schedules" : "radar";
  const collections = snapshot ? result.collections : { [path]: result };
  const endpoint = snapshot ? "snapshot" : path + "?all=true";
  return (
    <>
      <p>{tr("All authorized pages in one response. Select a collection to browse its records by page.")}</p>
      <div className="agent-row">
        {Object.entries(collections).map(([path, { items }]) => (
          <a
            key={path}
            className="agent-grant agent-back"
            href={"?view=preview&resource=" + encodeURIComponent(path)}
          >
            {path === "schedules" ? tr("Schedule") : collectionTitle(path).split(" · ").map(tr).join(" · ")} ·{" "}
            {items.length}
          </a>
        ))}
      </div>
      <details>
        <summary>
          {tr("JSON response · GET /")}
          {endpoint}
        </summary>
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
  const tr = useTranslations();
  const preview = result && !("error" in result) && !("complete" in result) ? result : null;
  const spec =
    selected && selected !== "files" && preview && !("start" in preview) ? collection(selected) : null;
  const endpoint =
    selected === "agenda" ? "schedules?days=" + agent.policy.days + "&" : (selected ?? "") + "?";
  return (
    <section className="knowledge-card agent-panel">
      <h2>{tr.zh ? agent.name + "能看到什么" : "View as " + agent.name}</h2>
      {choices.length > 0 && (
        <form method="get" className="agent-create">
          <input type="hidden" name="view" value="preview" />
          <label>
            {tr("Visible collection")}
            <select name="resource" defaultValue={selected}>
              {choices.map(([key, label]) => (
                <option key={key} value={key}>
                  {label.split(" · ").map(tr).join(" · ")}
                </option>
              ))}
            </select>
          </label>
          <button className="agent-button">{tr("Show records")}</button>
        </form>
      )}
      {preview && (
        <p>
          {selected === "files" ? (
            tr("Read only")
          ) : spec ? (
            spec.fields ? (
              tr(moduleLevels[agent.module_access[spec.module]])
            ) : (
              tr("Read only")
            )
          ) : tr.zh ? (
            <>
              日程 · {{ allow: "可以直接新增", review: "新增需确认", deny: "禁止新增" }[agent.policy.create]}
              {" · "}
              {{ allow: "可以直接修改", review: "修改需确认", deny: "禁止修改" }[agent.policy.update]}
            </>
          ) : (
            <>
              {tr("Schedule · Create")}{" "}
              {
                { allow: tr("directly"), review: tr("with approval"), deny: tr("denied") }[
                  agent.policy.create
                ]
              }
              {" · "}
              {tr("Update")}{" "}
              {
                { allow: tr("directly"), review: tr("with approval"), deny: tr("denied") }[
                  agent.policy.update
                ]
              }
            </>
          )}{" "}
          {tr("· Delete denied")}
        </p>
      )}
      {!agent.active && <p>{tr("Simulation only. This agent has no active key.")}</p>}
      {result && "error" in result ? (
        <p role="alert">
          {tr("The response exceeds 4 MiB. Select an individual collection to read it by page.")}
        </p>
      ) : result && "complete" in result ? (
        <FullReadPreview result={result} />
      ) : !preview ? (
        <p>{tr("No records are visible for this selection.")}</p>
      ) : (
        <>
          {"start" in preview && (
            <p>
              {preview.start ? (
                <>
                  {preview.start} – {preview.end}{" "}
                  {tr(
                    "· Hong Kong · Excludes completed, undated and trial entries and ranges extending outside the window.",
                  )}
                </>
              ) : (
                tr(
                  "All saved schedules. Select Upcoming agenda for individual occurrences and eligible revisions.",
                )
              )}
            </p>
          )}
          {!preview.items.length && <p>{tr("No visible entries on this page.")}</p>}
          {!("start" in preview)
            ? preview.items.map((item) => (
                <article className="agent-entry" key={item.id}>
                  <h3>
                    {String(
                      "bytes" in item
                        ? item.name
                        : item.name ||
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
                        <strong>{tr(key)}</strong>
                        {" · "}
                        {typeof value === "object"
                          ? JSON.stringify(value)
                          : typeof value === "boolean"
                            ? tr(String(value))
                            : key === "billingUnit"
                              ? tr(String(value))
                              : String(value)}
                      </p>
                    ))}
                </article>
              ))
            : preview.items.map((item) => (
                <article className="agent-entry" key={item.id + item.date}>
                  <p>
                    {item.date ?? ("weekdays" in item ? item.weekdays?.join(", ") : tr("Undated"))}{" "}
                    {item.endsOn && "– " + item.endsOn} ·{" "}
                    {tr.zh ? (item.kind === "one-off" ? "单次安排" : "重复安排") : item.kind}{" "}
                    {"revision" in item && tr("· Editable")}
                    {"startsOn" in item && item.startsOn && " " + tr("· From") + " " + item.startsOn}{" "}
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
              {tr("JSON response · GET /")}
              {selected === "files" ? "files" : endpoint + "page=" + page}
            </summary>
            <pre>{JSON.stringify(selected === "files" ? { items: preview.items } : preview, null, 2)}</pre>
          </details>
          {selected !== "files" && (
            <Pager
              page={page}
              more={!!preview.nextPage}
              view={"preview&resource=" + encodeURIComponent(selected ?? "")}
            />
          )}
        </>
      )}
    </section>
  );
}

export function Approvals({ data: { agent, requests } }: { data: Details }) {
  const tr = useTranslations();
  return (
    <section className="knowledge-card agent-panel">
      <h2>{tr("Pending changes")}</h2>
      {!requests.length && <p>{tr("Nothing is waiting for your approval.")}</p>}
      {requests.map((r) => {
        const moduleChange = r.proposal && "values" in r.proposal ? r.proposal : null;
        const proposed = r.proposal && !("values" in r.proposal) ? r.proposal : null;
        const stale = !!proposed && r.operation === "update" && r.revision !== proposed.revision;
        return (
          <form action={saveAgent} key={r.request_id} className="agent-entry approval-request">
            <Context agent={agent} />
            <input type="hidden" name="requestId" value={r.request_id} />
            <div className="approval-kind">
              {r.operation === "create"
                ? tr("Create") + (tr.zh ? "" : " ")
                : tr("Update") + (tr.zh ? "" : " ")}
              {moduleChange
                ? collectionTitle(r.resource).split(" · ").map(tr).join(" · ")
                : tr("a schedule entry")}{" "}
              · {agent.name}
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
                      <strong>{tr(key)}</strong>
                      <p>{value === null || value === "" ? tr("Empty") : String(value)}</p>
                    </div>
                  ))}
                <details>
                  <summary>{tr("Proposed JSON")}</summary>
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
                        <dt>{tr(field)}</dt>
                        <dd>
                          {r.operation === "update" && <>{r[field] || tr("Empty")} → </>}
                          {proposed[field] || tr("Empty")}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
            )}
            <details>
              <summary>
                {tr("Request details ·")} <DateStamp date={r.created_at} />
              </summary>
              <p>
                {tr("Request ID ·")} {r.request_id}
              </p>
            </details>
            {stale && <p role="alert">{tr("The original has changed. Reject this stale proposal.")}</p>}
            {!agent.active && <p>{tr("Approval requires an active key.")}</p>}
            <div className="agent-row">
              <button className="agent-button" name="operation" value="reject">
                {tr("Reject")}
              </button>
              <button
                className="agent-button primary"
                name="operation"
                value="approve"
                disabled={stale || !agent.active}
              >
                {tr.zh ? (r.operation === "create" ? "确认添加" : "确认修改") : tr("Approve change")}
              </button>
            </div>
          </form>
        );
      })}
    </section>
  );
}
