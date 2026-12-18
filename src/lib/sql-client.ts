import "server-only";
import { neon } from "@neondatabase/serverless";
import { isDemo } from "@/lib/database-config";

// Both adapters return rows. Keep values separate from SQL, including template calls.
async function query(text: string, values: unknown[] = []) {
  const { demoDatabase } = await import("@/lib/demo");
  const memory = await demoDatabase();
  return (await memory.query<Record<string, unknown>>(text, values)).rows;
}

function template(parts: TemplateStringsArray, ...values: unknown[]) {
  return query(
    parts.reduce((sql, part, i) => sql + "$" + i + part),
    values,
  );
}

export function sqlClient(connection: string) {
  if (!isDemo()) return neon(connection);
  if (connection !== "memory:demo") throw new Error("Expected the demo database");
  return Object.assign(template, { query });
}
