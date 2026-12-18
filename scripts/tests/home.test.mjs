import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { sourceLoader } from "./load-source.mjs";

test("Overview cards check the Owner before querying the database", async () => {
  const load = sourceLoader({
    "@/lib/auth-server": {
      requireSession(role) {
        assert.equal(role, "owner");
        throw Error("denied");
      },
    },
    "@/lib/database-config": {
      databaseConnection() {
        assert.fail("premature access");
      },
    },
  });
  const home = load("src/lib/home.ts");
  await assert.rejects(home.latestThreadEvent, /denied/);
  await assert.rejects(home.nextScheduleProposal, /denied/);
  await assert.rejects(load("src/lib/agents/daily.ts").todaysActivity, /denied/);
});

test("The demo catalogue and radio interview stay out of a regular workspace", () => {
  const load = sourceLoader({ "@/lib/database-config": { isDemo: () => false } });
  assert.deepEqual(load("src/content/files.ts").knowledgeFiles, []);
  assert.deepEqual(load("src/content/career.ts").careerActivities, []);
});

test("Fictional assistants see distinct projections and an approved suggestion reaches Schedule once", async (t) => {
  const original = process.env;
  const key = () => "cha_" + randomBytes(32).toString("base64url");
  const keys = { muse: key(), dou: key(), hermes: key(), grok: key() };
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  process.env = {
    ...original,
    NODE_ENV: "development",
    SITE_ENVIRONMENT: "development",
    VERCEL: "",
    VERCEL_ENV: "",
    CONTEXT_HOME_DEMO: "1",
    LOCAL_DEV_OWNER_AUTO_LOGIN: "enabled",
    DATABASE_URL: "",
    CONTEXT_HOME_DEMO_DIGEST: hash(keys.muse),
    CONTEXT_HOME_DEMO_DOU: hash(keys.dou),
    CONTEXT_HOME_DEMO_HERMES: hash(keys.hermes),
    CONTEXT_HOME_DEMO_GROK: hash(keys.grok),
  };
  t.after(async () => {
    process.env = original;
    await (await globalThis.contextHomeDemo)?.close();
    delete globalThis.contextHomeDemo;
  });
  const load = sourceLoader({
    "@/lib/auth-server": { requireSession: async (role) => assert.equal(role, "owner") },
  });
  const { agentRequest } = load("src/lib/agents/api.ts");
  const { getAgent, manageAgent } = load("src/lib/agents/owner.ts");
  const { latestThreadEvent, nextScheduleProposal } = load("src/lib/home.ts");
  const { scheduleItems } = load("src/lib/schedule.ts");
  const { demoAgent } = load("src/lib/demo-links.ts");
  const { runExamples } = await import("../demo-agents.mjs");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname.slice("/api/v1/".length);
    const response = await agentRequest(new Request(url, init), path.split("/"));
    if (path === "schedules") requests.push(await response.clone().json());
    return response;
  });
  await runExamples(3000, keys);
  assert.equal(requests.length, 3);
  const { cards } = await load("src/lib/career-progress.ts").getApplicationCards();
  assert.equal(cards[0].opportunity.organization, "Harbor Radio");
  assert.equal(cards[0].progress.history.length, 2);
  assert.equal(load("src/content/career.ts").careerActivities[0].id, "radio-portfolio");
  assert.equal(load("src/content/files.ts").knowledgeFiles[0].name, "route-cards-print.pdf");
  const { todaysActivity } = load("src/lib/agents/daily.ts");
  const { agents } = await todaysActivity();
  assert.equal(agents.length, 4);
  assert.equal(
    agents.reduce((n, a) => n + a.proposed, 0),
    3,
  );
  const museReport = agents.find((a) => a.name === "Muse");
  assert.equal(museReport.calls, 3);
  assert.equal(museReport.returned.get("Threads · Events"), 4);
  assert.equal(museReport.returned.get("Threads"), 2);
  assert.deepEqual([...agents.find((a) => a.name === "Grok Bot").returned], [["Radar", 5]]);
  async function snapshot(name) {
    const response = await agentRequest(
      new Request("http://127.0.0.1/api/v1/snapshot", {
        headers: { Authorization: "Bearer " + keys[name] },
      }),
      ["snapshot"],
    );
    assert.equal(response.status, 200);
    return (await response.json()).collections;
  }
  const muse = await snapshot("muse"),
    dou = await snapshot("dou"),
    hermes = await snapshot("hermes");
  assert.deepEqual(Object.keys(await snapshot("grok")), ["radar"]);
  const again = (await todaysActivity()).agents.find((a) => a.name === "Muse");
  assert.equal(again.returned.get("Threads · Events"), 8);
  assert.deepEqual(Object.keys(dou), ["schedules"]);
  assert.deepEqual(Object.keys(hermes), ["schedules"]);
  assert.ok(muse["threads/events"].items.some((e) => e.body.includes("school pickup")));
  assert.ok(!muse.diary && !muse.wallet && !muse.inventory && !muse.radar && !muse.career);
  assert.ok(!muse["career/activities"] && !muse.files && !muse.notes);
  assert.ok(dou.schedules.items.every((e) => !("notes" in e || "location" in e || "tags" in e)));
  assert.ok(!dou.schedules.items.some((e) => e.title === "Train to Harbor Bay"));
  assert.ok(hermes.schedules.items.some((e) => e.location?.startsWith("Central Station")));
  assert.match((await latestThreadEvent()).excerpt, /footbridge/);
  const pending = await nextScheduleProposal();
  assert.equal(pending.name, "Muse");
  const matches = async () => (await scheduleItems()).filter((row) => row.title === pending.title);
  assert.equal((await matches()).length, 0);
  const { agent, requests: queue } = await getAgent(demoAgent, "approvals", 1);
  const form = new FormData();
  for (const [k, v] of Object.entries({
    id: demoAgent,
    operation: "approve",
    revision: agent.revision,
    requestId: queue[0].request_id,
  }))
    form.set(k, v);
  await manageAgent(form);
  await assert.rejects(manageAgent(form), /conflict/);
  assert.equal((await matches()).length, 1);
  assert.equal((await nextScheduleProposal()).name, "小豆");
});
