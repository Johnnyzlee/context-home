import pg from "pg";
import { applyMigrations } from "./ops/migrations.mjs";
import { importSchedule } from "./ops/schedule-import.mjs";

// Only read explicitly exported, maintenance-only settings. Never fall back to
// the runtime connection. This command does not load the web app's .env files.
function migrationTarget(env) {
  const url = new URL(env.MIGRATION_DATABASE_URL);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.password ||
    !url.username ||
    url.hash ||
    url.port ||
    !/^[a-z0-9-]+$/.test(env.HOME_DB_ENDPOINT ?? "") ||
    !url.hostname.endsWith(".neon.tech") ||
    url.hostname.split(".")[0] !== env.HOME_DB_ENDPOINT ||
    !env.HOME_DB_NAME ||
    decodeURIComponent(url.pathname.slice(1)) !== env.HOME_DB_NAME ||
    [...url.searchParams.keys()].some((key) => key !== "sslmode") ||
    !["require", "verify-full"].includes(url.searchParams.get("sslmode"))
  )
    throw new Error("invalid-migration-target");
  url.search = "";
  return {
    connectionString: url.href,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
  };
}

let client;
try {
  client = new pg.Client(migrationTarget(process.env));
  await client.connect();
  await applyMigrations(client, undefined, { after: importSchedule });
  console.log("Context Home schema is ready.");
} catch {
  console.error(
    "Migration failed. Check the direct Neon connection, target settings, permissions and migration ledger.",
  );
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => {});
}
