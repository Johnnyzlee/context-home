import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));

export async function applyMigrations(client, directory = path.join(root, "database/migrations"), hooks = {}) {
  const baseline = JSON.parse(await readFile(path.join(root, "database/migration-baseline.json"), "utf8"));
  const files = (await readdir(directory)).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
  const sources = new Map(await Promise.all(files.map(async name => {
    const source = await readFile(path.join(directory, name), "utf8");
    const hash = createHash("sha256").update(source).digest("hex");
    if (baseline[name] && baseline[name] !== hash) throw new Error("historical-migration-modified");
    return [name, { source, hash }];
  })));
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(173528, 3)");
    await hooks.before?.(client);
    // 001–004 predate checksums. Bootstrap only a genuinely empty schema.
    const { rows: [state] } = await client.query(`SELECT
      to_regclass('context_home_migrations') IS NOT NULL AS ledger,
      EXISTS (SELECT 1 FROM pg_tables WHERE schemaname=current_schema()) AS populated`);
    if (!state.ledger) {
      if (state.populated) throw new Error("migration-ledger-mismatch");
      await client.query("CREATE TABLE context_home_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    }
    const ledger = await client.query("SELECT * FROM context_home_migrations ORDER BY name");
    const applied = new Set();
    const pendingHashes = [];
    const newlyApplied = [];
    for (const row of ledger.rows) {
      const file = sources.get(row.name);
      if (!file || (row.sha256 ? file.hash !== row.sha256 : baseline[row.name] !== file.hash)) throw new Error("migration-ledger-mismatch");
      applied.add(row.name);
      if (!row.sha256) pendingHashes.push(row.name);
    }
    for (const [name, { source, hash }] of sources) {
      if (applied.has(name)) continue;
      for (const sql of source.split(/^\s*-- statement-breakpoint\s*$/m).map(s => s.trim()).filter(Boolean)) await client.query(sql);
      if (baseline[name]) {
        await client.query("INSERT INTO context_home_migrations(name) VALUES($1)", [name]);
        pendingHashes.push(name);
      }
      else await client.query("INSERT INTO context_home_migrations(name,sha256) VALUES($1,$2)", [name, hash]);
      newlyApplied.push(name);
    }
    for (const name of pendingHashes) await client.query("UPDATE context_home_migrations SET sha256=$2 WHERE name=$1 AND sha256 IS NULL", [name, sources.get(name).hash]);
    await hooks.after?.(client);
    await client.query("COMMIT");
    for (const name of newlyApplied) console.log(JSON.stringify({ stage: "migration", name, status: "applied" }));
    return files.length;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
}
