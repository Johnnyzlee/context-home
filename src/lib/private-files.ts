import "server-only";
import { requireSession } from "@/lib/auth-server";
import { check, validId } from "@/lib/agents/policy";
import {
  environment,
  lockAgent,
  logActivity,
  transaction,
  type Agent,
  type Database,
} from "@/lib/agents/storage";

type Attachment = { id: string; name: string; content: string };
type FileInfo = { id: string; name: string; bytes: number; description: string; created: Date };
type Recipient = { id: string; name: string; revision: number };
type Grant = { file: string; agent: string; expires: Date };

export async function fileLibrary() {
  await requireSession("owner");
  return transaction(async (db) => {
    const env = [environment()];
    const files = await db.query<FileInfo>(
      `SELECT id,name,description,octet_length(content) AS bytes,created_at AS created
         FROM private_files WHERE environment=$1 ORDER BY created_at DESC,id`,
      env,
    );
    const agents = await db.query<Recipient>(
      `SELECT id,name,revision FROM workspace_agents WHERE environment=$1 AND enabled
         AND retired_at IS NULL AND key_digest IS NOT NULL
         AND (expires_at IS NULL OR expires_at>clock_timestamp()) ORDER BY lower(name),id`,
      env,
    );
    const grants = await db.query<Grant>(
      `SELECT g.file_id AS file,g.agent_id AS agent,least(g.expires_at,a.expires_at) AS expires
         FROM file_grants g JOIN workspace_agents a ON a.id=g.agent_id
        WHERE a.environment=$1 AND a.revision=g.agent_revision AND g.expires_at>clock_timestamp()`,
      env,
    );
    return { files: files.rows, agents: agents.rows, grants: grants.rows };
  });
}

export async function uploadPrivateFile(data: FormData) {
  await requireSession("owner");
  const file = data.get("file");
  const description = String(data.get("description") ?? "").trim();
  check(file instanceof File && file.size > 0 && file.size <= 3 * 1024 * 1024);
  const name = file.name.normalize("NFC").trim();
  check(
    name.length <= 140 &&
      description.length <= 200 &&
      !/[\p{Cc}\p{Cf}/\\:*?"<>|]/u.test(name) &&
      !name.startsWith(".") &&
      /\.(pdf|txt|jpg|jpeg|png)$/i.test(name),
  );
  const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
  await transaction((db) =>
    db.query(
      "INSERT INTO private_files(environment,name,description,content) VALUES ($1,$2,$3,decode($4,'base64'))",
      [environment(), name, description, bytes],
    ),
  );
}

export async function changeFileAccess(data: FormData) {
  await requireSession("owner");
  const file = data.get("file");
  const action = data.get("operation");
  check(validId(file));
  return transaction(async (db) => {
    if (action === "delete") {
      check(data.get("confirm") === "yes");
      const deleted = await db.query(
        "DELETE FROM private_files WHERE id=$1 AND environment=$2 RETURNING id",
        [file, environment()],
      );
      check(deleted.rows.length, 404, "not_found");
      return;
    }
    const [id, revision] = String(data.get("recipient")).split(":");
    check(validId(id) && (action === "share" || action === "revoke"));
    const agent = await lockAgent(db, "id", id);
    if (action === "share") {
      check(agent.active && agent.revision === Number(revision), 409, "conflict");
      const grant = await db.query(
        `INSERT INTO file_grants(file_id,agent_id,agent_revision,expires_at)
         SELECT id,$2,$3,clock_timestamp()+interval '1 hour' FROM private_files
          WHERE id=$1 AND environment=$4
         ON CONFLICT (file_id,agent_id) DO UPDATE
           SET agent_revision=excluded.agent_revision,expires_at=excluded.expires_at RETURNING file_id`,
        [file, id, agent.revision, environment()],
      );
      check(grant.rows.length, 404, "not_found");
    } else {
      await db.query("DELETE FROM file_grants WHERE file_id=$1 AND agent_id=$2", [file, id]);
    }
    await logActivity(db, id, {
      actor: "owner",
      action: action === "share" ? "Share file" : "Revoke file",
      result: "applied",
      read_refs: [file],
    });
  });
}

const allowed = `FROM file_grants g JOIN private_files f ON f.id=g.file_id
  WHERE g.agent_id=$1 AND g.agent_revision=$2 AND f.environment=$3 AND g.expires_at>clock_timestamp()`;

// The caller holds the identity lock. Do not expose the Owner's descriptions,
// other recipients or attachment bodies through the file list or snapshot.
export async function sharedFiles(db: Database, agent: Agent) {
  return (
    await db.query<{ id: string; name: string; bytes: number; expiresAt: Date }>(
      `SELECT f.id,f.name,octet_length(f.content) AS bytes,least(g.expires_at,$4::timestamptz) AS "expiresAt"
     ${allowed} ORDER BY f.created_at DESC,f.id`,
      [agent.id, agent.revision, environment(), agent.expires_at],
    )
  ).rows;
}

export async function sharedAttachment(db: Database, agent: Agent, id: string) {
  check(validId(id), 404, "not_found");
  const { rows } = await db.query<Attachment>(
    `SELECT f.id,f.name,encode(f.content,'base64') AS content ${allowed} AND f.id=$4 FOR SHARE OF f`,
    [agent.id, agent.revision, environment(), id],
  );
  check(rows[0], 404, "not_found");
  return rows[0];
}

export async function ownerAttachment(id: string) {
  await requireSession("owner");
  check(validId(id), 404, "not_found");
  const { rows } = await transaction((db) =>
    db.query<Attachment>(
      "SELECT id,name,encode(content,'base64') AS content FROM private_files WHERE id=$1 AND environment=$2",
      [id, environment()],
    ),
  );
  check(rows[0], 404, "not_found");
  return rows[0];
}

export function attachmentResponse(file: Attachment) {
  const encoded = encodeURIComponent(file.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(Buffer.from(file.content, "base64")), {
    headers: {
      "Content-Disposition": "attachment; filename*=UTF-8''" + encoded,
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
