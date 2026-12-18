import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { renderToStaticMarkup } from "react-dom/server";
import parser from "next/dist/compiled/node-html-parser/index.js";
import { sourceLoader } from "./load-source.mjs";
import { checkAgents } from "./agents-database.mjs";

test("Agent cards use one grant list and preserve independent Schedule settings", () => {
  const load = sourceLoader();
  const { AgentGrants } = load("src/components/agent-grants.tsx");
  const { closedPolicy } = load("src/lib/agents/policy.ts");
  const { moduleAccess } = load("src/lib/agents/modules.ts");
  const render = (policy, access = {}) => {
    const agent = { policy: { ...closedPolicy, ...policy }, module_access: moduleAccess(access) };
    return parser.parse(renderToStaticMarkup(AgentGrants({ agent })));
  };
  const grants = render({ read: "all" }, { career: "read", threads: "review", inventory: "allow" });
  assert.deepEqual(
    grants.querySelectorAll(".agent-grants > .agent-grant").map((el) => el.text),
    [
      "Schedule · Read only · All dates",
      "Career · Read only",
      "Threads · Write with approval",
      "Inventory · Write directly",
    ],
  );
  assert.equal(render({}).text, "No permissions granted");
  assert.equal(render({}, { radar: "read" }).text, "Radar · Read only");
  assert.equal(render({}, { diary: "read" }).text, "Diary · Read only");
  assert.equal(
    render({ create: "review" }).text,
    "Schedule · Create with approval · Update denied · No reads",
  );
  assert.equal(render({ read: "own", days: 1 }).text, "Schedule · Read only · Own entries · Today");
  assert.equal(
    render({ read: "window", create: "allow", update: "review" }).text,
    "Schedule · Create directly · Update with approval · Next 7 days",
  );
});

test("The Radar grant defaults closed and offers exactly the two documented choices", () => {
  const load = sourceLoader({
    "@/app/(knowledge)/agents/actions": { saveAgent: async () => {} },
    "@/components/agent-profile-form": {},
    "@/components/agent-key": {},
  });
  const { Permissions } = load("src/components/agent-ui.tsx");
  const { closedPolicy } = load("src/lib/agents/policy.ts");
  const { moduleAccess } = load("src/lib/agents/modules.ts");
  for (const level of ["off", "read"]) {
    const agent = {
      id: "synthetic",
      revision: 1,
      pending: 0,
      policy: closedPolicy,
      module_access: moduleAccess(level === "off" ? {} : { radar: level }),
    };
    const ui = parser.parse(renderToStaticMarkup(Permissions({ agent })));
    const grant = ui.querySelector("#grant-radar");
    assert.equal(ui.querySelector('label[for="grant-radar"]').text, "Radar");
    assert.match(ui.querySelector("#scope-radar").text, /expired and archived/);
    assert.equal(grant.getAttribute("aria-describedby"), "scope-radar");
    assert.deepEqual(
      grant.querySelectorAll("option").map((o) => o.text),
      ["No access", "Read only"],
    );
    assert.equal(grant.querySelector("option[selected]").getAttribute("value"), level);
    assert.equal(ui.querySelectorAll("#grant-career option").length, 4);
  }
});

test("Agent API grants, projection, atomic receipts, approval, audit and revocation", async () => {
  const db = new PGlite();
  try {
    const migrations = new URL("../../database/migrations/", import.meta.url);
    const legacy = {
      read: "window",
      days: 7,
      fields: ["time"],
      create: "deny",
      update: "deny",
      ownOnly: true,
    };
    for (const file of (await readdir(migrations)).sort()) {
      if (!/^\d{3}_.*\.sql$/.test(file) || file.startsWith("005_")) continue;
      await db.exec("BEGIN;\n" + (await readFile(new URL(file, migrations), "utf8")) + "\nCOMMIT;");
      if (file.startsWith("037_")) {
        await db.query(
          `INSERT INTO workspace_agents(environment,name,policy,key_digest,expires_at)
              VALUES('production','Legacy fixture',$1,repeat('c',64),'2099-01-01T00:00:00Z')`,
          [legacy],
        );
        await db.query(`INSERT INTO agent_requests(agent_id,request_id,fingerprint,operation,entry_id,state)
          SELECT id,gen_random_uuid(),repeat('d',64),'create','legacy-entry','applied' FROM workspace_agents`);
        await db.query(`INSERT INTO agent_activity(agent_id,actor,action,result,item_count)
          SELECT id,'agent','Read schedules','allowed',3 FROM workspace_agents`);
      }
    }
    const {
      rows: [existing],
    } =
      await db.query(`SELECT a.policy,a.module_access,a.key_digest=repeat('c',64) AND a.expires_at='2099-01-01T00:00:00Z' AS preserved,r.resource
        FROM workspace_agents a JOIN agent_requests r ON a.id=r.agent_id WHERE a.name='Legacy fixture'`);
    assert.deepEqual(existing, { policy: legacy, module_access: {}, preserved: true, resource: "schedules" });
    assert.deepEqual(
      (
        await db.query(
          "SELECT item_count,http_method,http_status,request_url,url_redacted FROM agent_activity",
        )
      ).rows,
      [
        {
          item_count: 3,
          http_method: null,
          http_status: null,
          request_url: null,
          url_redacted: null,
        },
      ],
    );
    await db.query("INSERT INTO schedule_import(source_digest) VALUES (repeat('a',64))");
    await db.query(`INSERT INTO inventory_items(id,name)
      SELECT gen_random_uuid(),'A paginated fixture '||n FROM generate_series(1,26) n`);
    await checkAgents(db);
  } finally {
    await db.close();
  }
});
