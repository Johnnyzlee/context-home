import { sqlClient as neon } from "@/lib/sql-client";
import { getSessionRole, requireSession } from "@/lib/auth-server";
import { databaseConnection, siteEnvironment } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  };
  if ((await getSessionRole()) !== "owner") return new Response(null, { status: 404, headers });
  await requireSession("owner");
  const connection = databaseConnection();
  if (!connection) return Response.json({ state: "unavailable" }, { status: 503, headers });
  try {
    const sql = neon(connection);
    const rows = await sql`SELECT 1 FROM schedule_import LIMIT 1`;
    if (!rows.length) return Response.json({ state: "unavailable" }, { status: 503, headers });
    return Response.json({ environment: siteEnvironment(), state: "ready" }, { headers });
  } catch {
    return Response.json({ state: "unavailable" }, { status: 503, headers });
  }
}
