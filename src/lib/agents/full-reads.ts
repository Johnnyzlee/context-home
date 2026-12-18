import "server-only";
import { readablePaths } from "@/lib/agents/collections";
import { scopedOpenApi } from "@/lib/agents/openapi";
import { check } from "@/lib/agents/policy";
import { readRecords } from "@/lib/agents/records";
import { readSchedules } from "@/lib/agents/schedules";
import type { Agent, Database } from "@/lib/agents/storage";

// Bound the projected UTF-8 JSON, including its envelope. Never return a
// successful prefix. The regular endpoints remain available for pagination.
const maxBytes = 4 * 1024 * 1024;
const byteSize = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

type Page = {
  page: number;
  nextPage: number | null;
  items: { id: string }[];
};

function reader() {
  let remaining = maxBytes;
  return async function collect<T extends Page>(load: (page: number) => Promise<T>) {
    const first = await load(1);
    let batch = first;
    for (;;) {
      // Count just the array contents and the comma between batches. Check
      // the complete envelope once below instead of re-encoding every prefix.
      remaining -= byteSize(batch.items) - 2 + (batch === first ? 0 : 1);
      check(remaining >= 0, 413, "pagination_required");
      if (batch !== first) first.items.push(...batch.items);
      if (batch.nextPage === null) return { ...first, nextPage: null };
      batch = await load(batch.nextPage);
    }
  };
}

function complete<T extends object>(data: T) {
  const result = { ...data, complete: true as const };
  check(byteSize(result) <= maxBytes, 413, "pagination_required");
  return result;
}

// The caller holds the identity lock in a repeatable-read transaction.
// Pin the Hong Kong day as well, even if a read crosses midnight.
export async function readAllSchedules(db: Database, agent: Agent) {
  const at = new Date();
  const collect = reader();
  return complete(await collect((page) => readSchedules(db, agent, page, undefined, at)));
}

export async function readAllRadar(db: Database, agent: Agent) {
  const at = new Date();
  const collect = reader();
  return complete(await collect((page) => readRecords(db, agent, "radar", page, at)));
}

export async function readSnapshot(db: Database, agent: Agent) {
  const paths = readablePaths(agent.policy, agent.module_access);
  check(paths.length, 403, "forbidden");
  const at = new Date();
  const collect = reader();
  const collections: Record<string, Page> = {};
  for (const path of paths) {
    collections[path] =
      path === "schedules"
        ? await collect((page) => readSchedules(db, agent, page, undefined, at))
        : await collect((page) => readRecords(db, agent, path, page, at));
  }
  // Use the same locked grants as the record projections. Count the hash
  // inside the complete envelope's byte limit, including in Owner View as.
  const { schemaHash } = scopedOpenApi(agent.policy, agent.module_access, agent.shared_files);
  return complete({ schemaHash, collections });
}
