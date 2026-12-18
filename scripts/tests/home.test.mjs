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

for (const language of ["en", "zh-CN"])
  test("Scoped clients, private files and approved changes · " + language, async (t) => {
    const zh = language === "zh-CN";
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
      CONTEXT_HOME_DEMO_LANGUAGE: language,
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
    await runExamples(3000, keys, language);
    assert.equal(requests.filter((r) => r.state === "pending").length, 3);
    assert.equal(requests.filter((r) => r.state === "applied").length, 3);
    const { cards } = await load("src/lib/career-progress.ts").getApplicationCards();
    assert.equal(cards[0].opportunity.organization, zh ? "海湾电台" : "Harbor Radio");
    assert.equal(cards[0].progress.history.length, 2);
    assert.equal(load("src/content/career.ts").careerActivities[0].id, "radio-portfolio");
    assert.equal(
      load("src/content/files.ts").knowledgeFiles[0][0],
      zh ? "海湾行程单.txt" : "harbor-bay-itinerary.txt",
    );
    const { todaysActivity } = load("src/lib/agents/daily.ts");
    const { agents } = await todaysActivity();
    assert.equal(agents.length, 4);
    assert.equal(
      agents.reduce((n, a) => n + a.proposed, 0),
      3,
    );
    const museReport = agents.find((a) => a.name === "Muse");
    assert.equal(museReport.calls, 3);
    assert.equal(museReport.returned.get("Wallet · Subscriptions"), 2);
    assert.equal(museReport.returned.get("Wallet · Bills"), 1);
    assert.equal(agents.find((a) => a.name === "Grok Bot").returned.get("Career · Applications"), 1);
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
    const grok = await snapshot("grok");
    assert.ok(Object.keys(grok).every((k) => k.split("/")[0] === "career"));
    assert.ok(grok.career.items.length && grok["career/activities"].items.length);
    assert.ok(Object.keys(muse).every((k) => k.split("/")[0] === "wallet"));
    assert.ok(muse["wallet/credit"].items.length && !("lastFour" in muse["wallet/credit"].items[0]));
    const again = (await todaysActivity()).agents.find((a) => a.name === "Muse");
    assert.equal(again.returned.get("Wallet · Subscriptions"), 4);
    assert.deepEqual(Object.keys(dou), ["schedules"]);
    assert.ok(hermes["threads/events"].items.some((e) => e.body.includes(zh ? "接孩子" : "school pickup")));
    assert.ok(hermes.inventory.items.some((i) => i.model.startsWith("Beam P2")));
    assert.ok(!hermes.diary && !hermes.wallet && !hermes.career && !hermes.files && !hermes.notes);
    assert.ok(dou.schedules.items.every((e) => !("notes" in e || "location" in e || "tags" in e)));
    assert.ok(!dou.schedules.items.some((e) => e.title === (zh ? "乘火车去海湾" : "Train to Harbor Bay")));
    assert.ok(
      hermes.schedules.items.some(
        (e) => e.time === "08:40" && e.location?.startsWith(zh ? "中央车站" : "Central Station"),
      ),
    );
    assert.match((await latestThreadEvent()).excerpt, zh ? /天桥/ : /footbridge/);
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

    await t.test(
      "One temporary download, isolated from snapshots, other agents and expired grants",
      async () => {
        const { fileLibrary, changeFileAccess, uploadPrivateFile, ownerAttachment } =
          load("src/lib/private-files.ts");
        const upload = new FormData();
        const payload = Uint8Array.from([0, 128, 254, 255]);
        upload.set("file", new File([payload], "行程.pdf"));
        upload.set("description", "private description");
        await uploadPrivateFile(upload);
        const library = await fileLibrary();
        const file = library.files.find((f) => f.name === "行程.pdf");
        assert.deepEqual([...Buffer.from((await ownerAttachment(file.id)).content, "base64")], [...payload]);
        const agent = library.agents.find((a) => a.name === "Hermes");
        const grant = new FormData();
        grant.set("file", file.id);
        grant.set("recipient", agent.id + ":" + agent.revision);
        grant.set("operation", "share");
        const path = "files/" + file.id;
        const get = (path, key = "hermes") =>
          agentRequest(
            new Request("http://127.0.0.1/api/v1/" + path, {
              headers: { Authorization: "Bearer " + keys[key] },
            }),
            path.split("/"),
          );
        assert.equal((await get(path)).status, 404);
        assert.equal((await (await get("access")).json()).sharedFiles, false);
        const before = (await (await get("snapshot")).json()).schemaHash;
        await changeFileAccess(grant);
        assert.equal((await get(path, "dou")).status, 404);
        assert.deepEqual((await (await get("files", "grok")).json()).items, []);
        const entries = (await (await get("files")).json()).items;
        assert.equal(entries.length, 1);
        assert.equal(entries[0].id, file.id);
        assert.ok(!("description" in entries[0]) && !("content" in entries[0]));
        const doc = await get("openapi.json");
        assert.ok((await doc.json()).paths["/files/{fileId}"]);
        const current = await (await get("snapshot")).json();
        assert.ok(!current.collections.files);
        assert.notEqual(current.schemaHash, before);
        assert.equal(current.schemaHash, doc.headers.get("OpenAPI-SHA256"));
        const response = await get(path);
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-disposition"), /^attachment/);
        assert.match(response.headers.get("cache-control"), /no-store/);
        assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [...payload]);
        const preview = (await getAgent(agent.id, "preview", 1, "files")).preview.items;
        assert.equal(preview[0].name, "行程.pdf");
        grant.set("operation", "revoke");
        await changeFileAccess(grant);
        assert.equal((await get(path)).status, 404);
        grant.set("operation", "share");
        await changeFileAccess(grant);
        const db = await globalThis.contextHomeDemo;
        await db.query("UPDATE file_grants SET expires_at=now()-interval '1 hour' WHERE file_id=$1", [
          file.id,
        ]);
        assert.equal((await get(path)).status, 404);
        await changeFileAccess(grant);
        await db.query("UPDATE workspace_agents SET revision=revision+1 WHERE id=$1", [agent.id]);
        assert.equal((await get(path)).status, 404);
        await assert.rejects(changeFileAccess(grant), /conflict/);
        grant.set("operation", "delete");
        await assert.rejects(changeFileAccess(grant));
        grant.set("confirm", "yes");
        await changeFileAccess(grant);
        await assert.rejects(ownerAttachment(file.id), /not_found/);
        upload.set("file", new File(["x"], "example.html"));
        await assert.rejects(uploadPrivateFile(upload));
        upload.set("file", new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.pdf"));
        await assert.rejects(uploadPrivateFile(upload));
      },
    );
  });
