import "server-only";
import { randomBytes } from "node:crypto";
import { requireSession } from "@/lib/auth-server";
import { AccessError, check, closedPolicy, validId, validatePolicy } from "@/lib/agents/policy";
import { agentName, parseProfile, type Profile } from "@/lib/agents/profile";
import {
  agentColumns,
  transaction,
  lockAgent,
  logActivity,
  digest,
  environment,
  type Agent,
  type Activity,
  type Database,
} from "@/lib/agents/storage";
import { sharedFiles } from "@/lib/private-files";
import { collectionTitle, readablePaths } from "@/lib/agents/collections";
import { readAllRadar, readAllSchedules, readSnapshot } from "@/lib/agents/full-reads";
import { moduleAccess, moduleNames } from "@/lib/agents/modules";
import { readRecords } from "@/lib/agents/records";
import { decide, type Receipt } from "@/lib/agents/requests";
import { readSchedules, pageSize } from "@/lib/agents/schedules";

export async function listAgents() {
  await requireSession("owner");
  return transaction(async (db) =>
    (
      await db.query<Agent & Pick<Profile, "runtime" | "host" | "connection">>(
        `SELECT ${agentColumns},a.runtime,a.host,a.connection
             FROM workspace_agents a WHERE retired_at IS NULL AND environment=$1 ORDER BY lower(name),id`,
        [environment()],
      )
    ).rows.map((row) => ({ ...row, module_access: moduleAccess(row.module_access) })),
  );
}

function previewChoices(agent: Agent) {
  const paths = readablePaths(agent.policy, agent.module_access);
  const files = agent.shared_files ? [["files", "Shared files"]] : [];
  if (!paths.length) return files;
  const [first, ...rest] = paths.map((path) => [
    path,
    path === "schedules" ? "Schedule" : collectionTitle(path),
  ]);
  return [
    first,
    ["snapshot", "All authorized collections"],
    ...(agent.policy.read !== "none" ? [["schedules-all", "Schedule · All pages"]] : []),
    ...(agent.policy.read === "all" ? [["agenda", "Schedule · Upcoming agenda"]] : []),
    ...(agent.module_access.radar === "read" ? [["radar-all", "Radar · All pages"]] : []),
    ...rest,
    ...files,
  ];
}

async function previewRead(db: Database, agent: Agent, selected: string, page: number) {
  try {
    switch (selected) {
      case "files":
        return { items: await sharedFiles(db, agent), page: 1, nextPage: null };
      case "snapshot":
        return await readSnapshot(db, agent);
      case "radar-all":
        return await readAllRadar(db, agent);
      case "schedules-all":
        return await readAllSchedules(db, agent);
      case "schedules":
      case "agenda":
        return await readSchedules(db, agent, page, selected === "agenda" ? agent.policy.days : undefined);
      default:
        return await readRecords(db, agent, selected, page);
    }
  } catch (error) {
    if (error instanceof AccessError && error.message === "pagination_required")
      return { error: error.message };
    throw error;
  }
}

type ActivityRow = Activity & {
  id: string;
  entry_id: string | null;
  occurred_at: Date;
  http_method: string | null;
  http_status: number | null;
  request_url: string | null;
  url_redacted: boolean | null;
  group_start: Date;
  group_end: Date;
  group_size: number;
  group_position: number;
  group_successes: number;
  group_failures: number;
  group_records: number | null;
};

async function readActivity(db: Database, id: string, page: number) {
  // Measure gaps before pagination. Owner decisions stay on the timeline
  // without bridging or splitting request groups. Only fetch the larger
  // reference arrays for events on the requested page.
  const { rows } = await db.query<ActivityRow>(
    `WITH gaps AS (
       SELECT id,actor,occurred_at,http_status,item_count,
         lag(occurred_at) OVER (PARTITION BY actor ORDER BY occurred_at DESC,id DESC)
           - occurred_at > interval '60 seconds' AS starts_group
       FROM agent_activity WHERE agent_id=$1
     ), numbered AS (
       SELECT *,count(*) FILTER (WHERE starts_group) OVER
         (PARTITION BY actor ORDER BY occurred_at DESC,id DESC) AS group_no
       FROM gaps
     ), selected AS (
       SELECT id,
         min(occurred_at) OVER g AS group_start, max(occurred_at) OVER g AS group_end,
         (count(*) OVER g)::int AS group_size, (row_number() OVER g)::int AS group_position,
         (count(*) FILTER (WHERE http_status BETWEEN 200 AND 299) OVER g)::int AS group_successes,
         (count(*) FILTER (WHERE http_status >= 400) OVER g)::int AS group_failures,
         (sum(coalesce(item_count,CASE WHEN http_status IS NOT NULL THEN 0 END)) OVER g)::float8 AS group_records
       FROM numbered
       WINDOW g AS (PARTITION BY actor,group_no ORDER BY occurred_at DESC,id DESC
         ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
       ORDER BY occurred_at DESC,id DESC LIMIT $2 OFFSET $3
     )
     SELECT l.*,r.entry_id,s.group_start,s.group_end,s.group_size,s.group_position,
       s.group_successes,s.group_failures,s.group_records
     FROM selected s JOIN agent_activity l ON l.id=s.id AND l.agent_id=$1
     LEFT JOIN agent_requests r
       ON r.agent_id=l.agent_id AND r.request_id=l.request_id AND r.state='applied' AND r.resource='schedules'
     ORDER BY l.occurred_at DESC,l.id DESC`,
    [id, pageSize + 1, (page - 1) * pageSize],
  );
  return rows;
}

export async function getAgent(id: string, view: string, page: number, resource?: string) {
  await requireSession("owner");
  check(validId(id), 404, "not_found");
  return transaction(async (db) => {
    const full =
      view === "preview" &&
      (resource === "snapshot" || resource === "schedules-all" || resource === "radar-all");
    const agent = await lockAgent(db, "id", id, full);
    const profile =
      view === "profile"
        ? (
            await db.query<Profile>(
              "SELECT name,runtime,host,access_point,connection,setup_notes FROM workspace_agents WHERE id=$1",
              [agent.id],
            )
          ).rows[0]
        : null;
    const choices = previewChoices(agent);
    const selected = resource ?? choices[0]?.[0];
    const preview =
      view === "preview" && selected && choices.some(([key]) => selected === key)
        ? await previewRead(db, agent, selected, page)
        : null;
    const activity = view === "activity" ? await readActivity(db, agent.id, page) : [];
    // Resolve links at display time. Store only opaque references in the log.
    const references = [
      ...new Set(
        activity
          .slice(0, pageSize)
          .filter((row) => row.action === "Read schedules")
          .flatMap((row) => row.read_refs ?? []),
      ),
    ];
    const entries = references.length
      ? (
          await db.query<{ ref: string; kind: string; id: string; title: string }>(
            `WITH names AS (SELECT id,kind,title,encode(sha256(convert_to(id,'UTF8')),'hex') AS ref FROM schedule_entries)
        SELECT * FROM names WHERE ref=ANY($1::text[])`,
            [references],
          )
        ).rows
      : [];
    const links = new Map(entries.map((e) => [e.ref, e]));
    const requests =
      view === "approvals"
        ? (
            await db.query<
              Receipt & {
                created_at: Date;
                title: string | null;
                date: string | null;
                time: string | null;
                location: string | null;
                revision: number | null;
              }
            >(
              `SELECT r.*,e.title,e.event_date::text AS date,e.time_text AS time,e.location,e.revision
      FROM agent_requests r LEFT JOIN schedule_entries e ON r.resource='schedules' AND e.id=r.entry_id
      WHERE r.agent_id=$1 AND r.state='pending' ORDER BY r.created_at,r.request_id`,
              [agent.id],
            )
          ).rows
        : [];
    return { agent, profile, preview, choices, selected, activity, requests, links };
  });
}

export async function createAgent(name: unknown) {
  await requireSession("owner");
  const validated = agentName(name);
  return transaction(async (db) => {
    const {
      rows: [agent],
    } = await db.query<{ id: string }>(
      "INSERT INTO workspace_agents(environment,name,policy) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
      [environment(), validated, closedPolicy],
    );
    check(agent, 409, "duplicate");
    await logActivity(db, agent.id, { actor: "owner", action: "Create agent", result: "saved" });
    return agent.id;
  });
}

// A profile is Owner documentation. Editing it must never cancel a proposal or change access.
export async function updateAgentProfile(form: FormData) {
  await requireSession("owner");
  const id = form.get("id");
  check(validId(id));
  const profile = parseProfile(form);
  return transaction(async (db) => {
    const agent = await lockAgent(db, "id", id);
    check(String(agent.revision) === form.get("revision"), 409, "conflict");
    try {
      await db.query(
        `UPDATE workspace_agents SET name=$2,runtime=$3,host=$4,access_point=$5,
          connection=$6,setup_notes=$7,revision=revision+1 WHERE id=$1`,
        [
          id,
          profile.name,
          profile.runtime,
          profile.host,
          profile.access_point,
          profile.connection,
          profile.setup_notes,
        ],
      );
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505")
        throw new AccessError(409, "duplicate");
      throw error;
    }
    await logActivity(db, id, { actor: "owner", action: "Edit profile", result: "saved" });
    return id;
  });
}

function submittedAccess(form: FormData, agent: Agent) {
  return moduleAccess(
    Object.fromEntries(
      moduleNames.map((key) => {
        const values = form.getAll(key);
        if (key === "radar" && !values.length) return [key, agent.module_access.radar];
        check(values.length === 1);
        return [key, values[0]];
      }),
    ),
  );
}

export async function manageAgent(form: FormData) {
  await requireSession("owner");
  const id = form.get("id"),
    operation = form.get("operation");
  check(validId(id));
  return transaction(async (db) => {
    const agent = await lockAgent(db, "id", id);
    check(String(agent.revision) === form.get("revision"), 409, "conflict");
    if (operation === "approve" || operation === "reject") {
      const requestId = form.get("requestId");
      check(validId(requestId));
      const action = await decide(db, agent, requestId, operation === "approve");
      await logActivity(db, id, {
        actor: "owner",
        action: "Review " + action,
        request_id: requestId,
        result: operation === "approve" ? "applied" : "rejected",
      });
      return { id, view: "approvals" };
    }

    let view = "credentials",
      secret: string | undefined;
    const event: Activity = { actor: "owner", action: "", result: "saved" };
    if (operation === "save" || operation === "permissions") {
      view = "permissions";
      const policy = validatePolicy({
        read: form.get("read"),
        days: Number(form.get("days")),
        fields: form.getAll("fields"),
        create: form.get("create"),
        update: form.get("update"),
        ownOnly: form.get("targets") !== "visible",
      });
      // Older permission forms have no Radar control. Keep its current
      // value. Schedule-only saves retain every independent module grant.
      const access = operation === "permissions" ? submittedAccess(form, agent) : agent.module_access;
      await db.query("UPDATE workspace_agents SET policy=$2,module_access=$3 WHERE id=$1", [
        id,
        policy,
        access,
      ]);
      event.action = "Change permissions";
      event.fields = [
        policy.read,
        policy.days + (policy.read === "all" ? " days for changes and agenda" : " days"),
        ...policy.fields,
        "Create " + policy.create,
        "Update " + policy.update,
        policy.ownOnly ? "Own only" : "Visible",
      ];
      if (operation === "permissions")
        event.fields.push(...moduleNames.map((key) => key + " " + access[key]));
    } else if (operation === "retire") {
      check(form.get("confirm") === "yes", 400, "confirm");
      await db.query(
        `UPDATE workspace_agents SET retired_at=clock_timestamp(),enabled=false,key_digest=NULL,expires_at=NULL,
        policy=$2,module_access='{}',access_point='',runtime='',host='',connection='',setup_notes='',name='Removed agent' WHERE id=$1`,
        [id, closedPolicy],
      );
      event.action = "Delete agent";
      view = "removed";
    } else if (operation === "enable" || operation === "disable") {
      await db.query("UPDATE workspace_agents SET enabled=$2 WHERE id=$1", [id, operation === "enable"]);
      event.action = operation === "enable" ? "Enable agent" : "Disable agent";
    } else if (operation === "issue") {
      const lifetime = form.get("lifetime");
      check(
        agent.enabled && typeof lifetime === "string" && ["7", "30", "90", "365", "never"].includes(lifetime),
      );
      check(!agent.has_key || form.get("confirm") === "yes", 400, "confirm");
      const days = lifetime === "never" ? null : Number(lifetime);
      secret = "cha_" + randomBytes(32).toString("base64url");
      await db.query(
        "UPDATE workspace_agents SET key_digest=$2,expires_at=clock_timestamp()+$3::int*interval '1 day' WHERE id=$1",
        [id, digest(secret), days],
      );
      event.action = agent.has_key ? "Rotate key" : "Issue key";
      event.fields = [days === null ? "Never expires" : days + " days"];
    } else if (operation === "remove-expiry") {
      check(agent.active && agent.expires_at && form.get("confirm") === "yes", 400, "confirm");
      const changed = await db.query(
        "UPDATE workspace_agents SET expires_at=NULL WHERE id=$1 AND expires_at>clock_timestamp() RETURNING id",
        [id],
      );
      check(changed.rows.length, 409, "conflict");
      event.action = "Remove key expiry";
    } else if (operation === "revoke") {
      check(form.get("confirm") === "yes", 400, "confirm");
      await db.query("UPDATE workspace_agents SET key_digest=NULL,expires_at=NULL WHERE id=$1", [id]);
      event.action = "Revoke key";
    } else check(false);
    await db.query("UPDATE workspace_agents SET revision=revision+1 WHERE id=$1", [id]);
    // No pending request may survive an authorization change, even if permissions
    // are later restored to their previous values.
    const cancelled = await db.query(
      "UPDATE agent_requests SET state='cancelled',proposal=NULL WHERE agent_id=$1 AND state='pending' RETURNING request_id",
      [id],
    );
    if (cancelled.rows.length)
      event.fields = [...(event.fields ?? []), cancelled.rows.length + " proposals cancelled"];
    await logActivity(db, id, event);
    return { id, view, secret };
  });
}
