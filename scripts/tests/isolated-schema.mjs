// One private namespace per run. No public tables are on these sessions' search paths.
import assert from "node:assert/strict";
import { sourceLoader } from "./load-source.mjs";

export function testModules(client, intercept = () => {}, overrides = {}) {
  const sql = (strings, ...parameters) =>
    sql.query(
      strings.reduce((s, part, i) => s + (i ? "$" + i : "") + part, ""),
      parameters,
    );
  sql.query = async (query, parameters) => {
    intercept(query);
    return (await client.query(query, parameters)).rows;
  };
  return sourceLoader({
    ...overrides,
    "@/lib/auth-server": { requireSession: async (role) => assert.equal(role, "owner") },
    "@/lib/database-config": { isDemo: () => false, databaseConnection: () => "postgres://isolated.invalid" },
    "@/lib/sql-client": { sqlClient: () => sql },
    "next/cache": { revalidatePath() {} },
    "next/navigation": {
      redirect() {
        throw new Error("unexpected-redirect");
      },
    },
  });
}
