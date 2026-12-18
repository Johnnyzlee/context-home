import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { testModules } from "./isolated-schema.mjs";
import { form as radarForm } from "./radar-database.mjs";
import { sourceLoader } from "./load-source.mjs";
import { checkOpenApi, contract } from "./agent-openapi.mjs";
import { checkRadarAccess } from "./agent-radar-database.mjs";
import { checkActivity } from "./agent-activity-database.mjs";

// Run the real DAL and HTTP handler against an isolated runtime session. Only
// the connection lifecycle, date, and browser identity are supplied by the test.
export async function checkAgents(db, other) {
  let owner = true,
    environment = "development";
  function modules(session, career) {
    return sourceLoader({
      "@/lib/auth-server": {
        requireSession(role) {
          assert.ok(owner && role === "owner", "owner_required");
        },
      },
      "@/content/career": career ?? { careerOpportunities: [], careerActivities: [], careerTrackLabels: {} },
      "@/lib/calendar": { dateKeyInHongKong: () => "2098-01-01" },
      "@/lib/database-config": { databaseConnection: () => "isolated", siteEnvironment: () => environment },
      "@neondatabase/serverless": {
        Client: class {
          on() {}
          async connect() {}
          async end() {}
          async query(text, args) {
            try {
              return await session.query(text, args);
            } catch (error) {
              if (error.code) console.error("Agent test SQLSTATE", error.code);
              throw error;
            }
          }
        },
      },
    });
  }
  const load = modules(db);
  const { listAgents, getAgent, createAgent, manageAgent, updateAgentProfile } =
    load("src/lib/agents/owner.ts");
  const { agentRequest } = load("src/lib/agents/api.ts");
  const form = (fields) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) for (const item of [v].flat()) f.append(k, item);
    return f;
  };
  owner = false;
  for (const call of [
    () => listAgents(),
    () => createAgent("No access"),
    () => getAgent(randomUUID(), "preview", 1),
    () => getAgent(randomUUID(), "activity", 2),
    () => manageAgent(form({})),
    () => updateAgentProfile(form({})),
  ])
    await assert.rejects(call, /owner_required/);
  owner = true;
  const id = await createAgent("Integration agent");
  const second = await createAgent("Other agent");
  await assert.rejects(createAgent("integration AGENT"), /duplicate/);
  const find = async (identity) => (await listAgents()).find((a) => a.id === identity);
  const change = async (operation, options = {}, identity = id) =>
    manageAgent(form({ id: identity, revision: (await find(identity)).revision, operation, ...options }));
  const issue = async (identity = id) =>
    (await change("issue", { lifetime: 30, confirm: "yes" }, identity)).secret;
  let token = await issue();
  const secondToken = await issue(second);
  const call = async (
    path,
    { method = "GET", body, key = randomUUID(), secret = token, handler = agentRequest, headers } = {},
  ) => {
    const request = new Request("http://127.0.0.1:3000/api/v1/" + path, {
      method,
      headers: {
        authorization: "Bearer " + secret,
        "idempotency-key": key,
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const response = await handler(request, new URL(request.url).pathname.split("/").slice(3));
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.ok(!response.headers.has("set-cookie"));
    const bytes = await response.bytes();
    const data = JSON.parse(new TextDecoder().decode(bytes));
    const hash = response.headers.get("OpenAPI-SHA256");
    if (path === "openapi.json" && response.ok) {
      assert.match(response.headers.get("content-type"), /^application\/json/);
      assert.equal(hash, createHash("sha256").update(bytes).digest("hex"));
    } else if (path === "snapshot" && (response.ok || response.status === 413)) {
      assert.match(hash, /^[a-f0-9]{64}$/);
      if (response.ok) assert.equal(data.schemaHash, hash);
    } else {
      assert.equal(hash, null, "No schema fingerprint on an unrelated or denied response");
    }
    return { status: response.status, body: data, ...(hash && { schemaHash: hash }) };
  };
  const denied = async (status, ...args) => assert.equal((await call(...args)).status, status);
  const write = {
    method: "POST",
    key: randomUUID(),
    body: { title: "Synthetic agent schedule", date: "2098-01-01" },
  };
  await denied(403, "schedules");
  await denied(403, "schedules", write);
  await denied(401, "access", { secret: token + "x" });
  await denied(404, "diary");
  await denied(405, "schedules", { method: "DELETE" });
  environment = "preview";
  await denied(401, "access");
  assert.equal((await listAgents()).length, 0);
  environment = "development";
  const policy = {
    read: "own",
    days: 7,
    fields: ["time"],
    create: "allow",
    update: "review",
    targets: "own",
  };
  await change("save", policy);
  await assert.rejects(change("save", { ...policy, revision: "1" }), /conflict/);
  await denied(403, "schedules?days=8");
  await denied(400, "schedules?days=1&days=1");
  await denied(400, "schedules", { ...write, body: { ...write.body, notes: "blocked" } });
  await denied(403, "schedules", { ...write, body: { ...write.body, location: "blocked" } });
  await denied(400, "schedules", { ...write, body: { ...write.body, date: "2098-02-31" } });
  await denied(403, "schedules", { ...write, body: { ...write.body, date: "2098-01-08" } });
  await denied(400, "schedules", { ...write, key: "invalid" });
  const first = await call("schedules", write);
  assert.equal(first.status, 200);
  assert.equal(first.body.state, "applied");
  assert.deepEqual(await call("schedules", write), first);
  await denied(409, "schedules", { ...write, body: { ...write.body, title: "Changed" } });
  await denied(404, "requests/" + write.key, { secret: secondToken });
  const path = "schedules/" + first.body.id;
  const ref = (
    await db.query("SELECT entry_id FROM agent_requests WHERE agent_id=$1 AND request_id=$2", [id, write.key])
  ).rows[0].entry_id;
  await db.query(
    "UPDATE schedule_entries SET note='synthetic-hidden',location='synthetic-hidden' WHERE id=$1",
    [ref],
  );
  const listed = await call("schedules");
  assert.equal(listed.status, 200);
  assert.equal(listed.body.items.length, 1);
  assert.equal(listed.body.items[0].revision, 1);
  assert.ok(!JSON.stringify(listed.body).includes("synthetic-hidden"));
  assert.deepEqual((await getAgent(id, "preview", 1)).preview, listed.body);
  assert.ok((await call("openapi.json")).body.paths["/schedules/{id}"].patch);
  const patch = { method: "PATCH", body: { time: "10:00", revision: 1 }, key: randomUUID() };
  await change("save", { ...policy, read: "window", update: "allow" }, second);
  await denied(404, path, { ...patch, secret: secondToken });
  assert.equal((await call(path, patch)).status, 202);
  assert.equal((await call("schedules")).body.items[0].time, null);
  await assert.rejects(change("approve", { requestId: patch.key }, second), /conflict/);
  await change("approve", { requestId: patch.key });
  assert.equal((await call("requests/" + patch.key)).body.state, "applied");
  assert.equal((await call("schedules")).body.items[0].time, "10:00");
  await assert.rejects(change("approve", { requestId: patch.key }), /conflict/);
  assert.equal(
    (await db.query("SELECT note FROM schedule_entries WHERE id=$1", [ref])).rows[0].note,
    "synthetic-hidden",
  );
  await denied(409, path, { ...patch, key: randomUUID() });
  const stale = { ...patch, key: randomUUID(), body: { revision: 2, title: "Stale" } };
  assert.equal((await call(path, stale)).status, 202);
  await db.query("UPDATE schedule_entries SET revision=revision+1 WHERE id=$1", [ref]);
  await assert.rejects(change("approve", { requestId: stale.key }), /conflict/);
  await change("reject", { requestId: stale.key });
  assert.equal((await call("requests/" + stale.key)).body.state, "rejected");
  await change("save", { ...policy, create: "review" });
  const delayed = randomUUID();
  assert.equal((await call("schedules", { ...write, key: delayed })).status, 202);
  await change("disable");
  await denied(401, "schedules");
  await change("enable");
  assert.equal((await call("requests/" + delayed)).body.state, "cancelled");
  const old = token;
  token = await issue();
  await denied(401, "access", { secret: old });
  await change("save", { ...policy, update: "allow" });
  const applied = await call(path, { ...patch, key: randomUUID(), body: { time: "12:30", revision: 3 } });
  assert.equal(applied.body.state, "applied");
  const history = await getAgent(id, "activity", 1);
  assert.ok(
    history.activity.some(
      (a) => a.http_method === "PATCH" && a.request_url.endsWith(path) && a.http_status === 200,
    ),
  );
  assert.ok(history.activity.some((a) => a.http_method === "POST" && a.http_status === 409));
  assert.ok(history.activity.some((a) => a.http_status === 202 && a.result === "pending"));
  assert.ok(
    history.activity.some((a) => a.actor === "owner" && a.http_status === null && a.request_url === null),
  );
  assert.equal(history.links.get(first.body.id)?.title, write.body.title);
  assert.ok(history.activity.some((a) => a.result === "conflict"));
  assert.ok(
    !JSON.stringify(history).includes(token) && !JSON.stringify(history).includes("synthetic-hidden"),
  );
  if (other) {
    const concurrent = { ...write, key: randomUUID() };
    const results = await Promise.all([
      call("schedules", concurrent),
      call("schedules", { ...concurrent, handler: modules(other)("src/lib/agents/api.ts").agentRequest }),
    ]);
    assert.equal(results[0].status, 200);
    assert.deepEqual(results[0], results[1]);
    assert.equal((await call("schedules")).body.items.length, 2);
  }
  // Exercise both types of schedule, denied fields and Hong Kong boundaries.
  await db.query(`INSERT INTO schedule_entries(id,kind,title,event_date,tags) VALUES
    ('agent-too-late','one-off','hidden','2098-01-08','{}'),
    ('agent-complete','one-off','hidden','2098-01-02','{}'),
    ('agent-pending','one-off','hidden',null,'{}')`);
  await db.query(
    "INSERT INTO schedule_manual_completions(entry_kind,entry_id) VALUES('one-off','agent-complete')",
  );
  await db.query(`INSERT INTO schedule_entries(id,kind,title,weekdays,starts_on,ends_on,status,tags,time_text)
    VALUES ('agent-weekly','recurring','Weekly','{monday,tuesday,wednesday,thursday,friday,saturday,sunday}',
    '2098-01-03','2098-01-04','confirmed','{}','09:00')`);
  const visible = await call("schedules", { secret: secondToken });
  const ownOnly = (await call("schedules?all=true")).body;
  assert.deepEqual(ownOnly.items, (await call("schedules")).body.items);
  assert.ok(!ownOnly.items.some((row) => row.title === "Weekly" || row.title === "hidden"));
  assert.ok(!JSON.stringify(ownOnly).includes("synthetic-hidden"));
  assert.deepEqual((await call("snapshot")).body.collections.schedules.items, ownOnly.items);
  assert.deepEqual(
    (await call("schedules?all=true", { secret: secondToken })).body.items,
    visible.body.items,
  );
  assert.ok(!visible.body.items.some((row) => row.title === "hidden" || row.revision));
  assert.deepEqual(
    visible.body.items.filter((row) => row.title === "Weekly").map((row) => row.date),
    ["2098-01-03", "2098-01-04"],
  );
  await change("save", { ...policy, fields: [], read: "window", create: "deny", update: "deny" }, second);
  const minimal = await call("schedules?days=1", { secret: secondToken });
  assert.ok(
    minimal.body.items.every((row) => !Object.hasOwn(row, "time") && !Object.hasOwn(row, "location")),
  );
  await denied(403, path, { ...patch, secret: secondToken });
  assert.ok(!(await call("openapi.json", { secret: secondToken })).body.paths["/schedules"].post);
  await change("revoke", { confirm: "yes" });
  await denied(401, "access");
  await denied(401, "snapshot");
  assert.equal((await call("access", { secret: secondToken })).status, 200);
  await db.query("UPDATE workspace_agents SET expires_at=now()-interval '1 hour' WHERE id=$1", [second]);
  await denied(401, "access", { secret: secondToken });
  assert.equal((await getAgent(second, "activity", 1)).activity[0].http_status, 401);

  // A migrated policy must remain closed on every new surface.
  const { moduleNames } = load("src/lib/agents/modules.ts");
  const { resources } = load("src/lib/agents/collections.ts");
  const grants = (level) =>
    Object.fromEntries(
      moduleNames.map((name) => [name, name === "radar" && level !== "off" ? "read" : level]),
    );
  assert.deepEqual((await find(second)).module_access, grants("off"));
  await assert.rejects(change("remove-expiry", { confirm: "yes" }, second), /confirm/);
  const fresh = async (name) => {
    const who = await createAgent("Fixture " + name);
    token = (await change("issue", { lifetime: "never" }, who)).secret;
    assert.ok((await find(who)).has_key);
    return who;
  };
  const changeModules = async (grants, who) => {
    const { policy } = await find(who);
    return change("permissions", { ...policy, targets: policy.ownOnly ? "own" : "visible", ...grants }, who);
  };
  const fullReader = await fresh("full reads");
  await denied(403, "schedules?all=true");
  await denied(403, "snapshot");
  assert.ok(!(await call("openapi.json")).body.paths["/snapshot"]);
  assert.equal((await getAgent(fullReader, "preview", 1, "snapshot")).preview, null);
  for (const query of [
    "all",
    "all=1",
    "all=false",
    "all=true&page=1",
    "days=1&all=true",
    "all=true&all=true",
  ]) {
    await denied(400, "schedules?" + query);
  }
  await denied(400, "snapshot?page=1");
  await denied(405, "snapshot", { method: "POST", body: {} });
  await denied(405, "snapshot", { method: "DELETE" });
  await denied(400, "inventory?all=true");
  await db.query(`INSERT INTO schedule_entries(id,kind,title,event_date,tags,note)
    SELECT 'full-read-'||n,'one-off','Visible '||n,'2098-01-06','{}','hidden note'
    FROM generate_series(1,31) n`);
  await change("save", { ...policy, read: "window", update: "deny", create: "deny" }, fullReader);
  const windowRead = (await call("schedules?all=true")).body;
  assert.ok(windowRead.complete && windowRead.items.length > 25);
  assert.equal(windowRead.end, "2098-01-07");
  assert.ok(windowRead.items.every((r) => r.title !== "hidden" && !("notes" in r)));
  assert.deepEqual((await getAgent(fullReader, "preview", 1, "schedules-all")).preview, windowRead);
  await changeModules({ ...grants("off"), inventory: "read" }, fullReader);
  // A client can reuse the verified description across complete reads.
  // Exercise the real response headers and parse the same snapshot after a refresh.
  let cached;
  const patrol = async (expectedPaths) => {
    const paths = [];
    const get = async (path) => {
      paths.push(path);
      const result = await call(path);
      assert.equal(result.status, 200);
      return result;
    };
    const { body } = await get("snapshot");
    if (cached?.schemaHash !== body.schemaHash) {
      const document = await get("openapi.json");
      assert.equal(document.schemaHash, body.schemaHash);
      cached = document;
    }
    contract(cached.body).read("snapshot", body);
    assert.deepEqual(paths, expectedPaths);
    return body;
  };
  const mixed = await patrol(["snapshot", "openapi.json"]);
  assert.deepEqual(Object.keys(mixed.collections), ["schedules", "inventory"]);
  assert.deepEqual(mixed.collections.schedules.items, windowRead.items);
  assert.equal(mixed.complete, true);
  assert.deepEqual((await getAgent(fullReader, "preview", 1, "snapshot")).preview, mixed);
  assert.deepEqual(await patrol(["snapshot"]), mixed);
  token = await issue(fullReader);
  assert.deepEqual(await patrol(["snapshot"]), mixed, "Credential rotation preserves an unchanged schema");
  const fullSchema = cached.body.paths;
  const fullProperties =
    fullSchema["/snapshot"].get.responses[200].content["application/json"].schema.properties;
  assert.deepEqual(Object.keys(fullProperties.collections.properties), ["schedules", "inventory"]);
  assert.ok(fullSchema["/schedules"].get.parameters.some((p) => p.name === "all"));
  assert.ok(fullSchema["/schedules"].get.responses[413]);
  assert.ok(!fullSchema["/snapshot"].post);
  await change("save", { ...policy, read: "none", update: "deny" }, fullReader);
  const withoutSchedule = await patrol(["snapshot", "openapi.json"]);
  assert.deepEqual(Object.keys(withoutSchedule.collections), ["inventory"]);
  assert.notEqual(withoutSchedule.schemaHash, mixed.schemaHash);
  assert.equal((await getAgent(fullReader, "preview", 1, "schedules-all")).preview, null);
  await denied(403, "schedules?all=true");
  const inventory = [];
  let inventoryPage = 1;
  while (inventoryPage) {
    const page = (await call("inventory?page=" + inventoryPage)).body;
    inventory.push(...page.items);
    inventoryPage = page.nextPage;
  }
  assert.ok(inventory.length > 25);
  assert.deepEqual(withoutSchedule.collections.inventory.items, inventory);
  await changeModules(grants("off"), fullReader);
  await denied(403, "snapshot");

  const reader = await fresh("reader");
  const permissions = (await call("access")).body;
  assert.equal(permissions.expiresAt, null);
  assert.deepEqual(permissions.modules, grants("off"));
  assert.ok(!(await call("openapi.json")).body.paths["/wallet"]);
  await assert.rejects(change("issue", { lifetime: 7 }, reader), /confirm/);
  await assert.rejects(changeModules({ diary: "allow" }, reader), /invalid_request/);
  await assert.rejects(changeModules({ ...grants("off"), wallet: "delete" }, reader), /invalid_request/);
  const all = { ...policy, fields: [], read: "all", create: "deny", update: "deny" };
  await change("save", all, reader);
  // The Owner agenda includes this date. Even the widest Agent read must exclude it.
  const radarTitle = "Private Radar milestone " + randomUUID();
  const radar = testModules(db)("src/lib/radar.ts");
  const radarId = await radar.saveRadar(radarForm({ title: radarTitle }, [{ date: "2098-01-02" }]));
  await db.query(
    "INSERT INTO schedule_entries(id,kind,title,event_date,tags) VALUES ('agent-past','one-off','Past','2097-12-30','{}')",
  );
  await db.query(
    "INSERT INTO schedule_entries(id,kind,title,weekdays,status,tags,time_text) VALUES ('agent-trial','recurring','Trial','{monday}','trial','{}','09:00')",
  );
  let result = (await call("schedules")).body;
  assert.equal(result.items.length, 25);
  assert.equal(result.nextPage, 2);
  assert.equal(result.start, null);
  assert.deepEqual((await getAgent(reader, "preview", 1)).preview, result);
  const rows = [...result.items];
  while (result.nextPage) {
    result = (await call("schedules?page=" + result.nextPage)).body;
    rows.push(...result.items);
  }
  assert.ok(rows.some((r) => r.title === "Past") && rows.some((r) => r.status === "trial"));
  assert.equal(rows.filter((r) => r.title === "hidden").length, 3);
  assert.equal(rows.filter((r) => r.title === "Weekly").length, 1);
  const everything = (await call("schedules?all=true")).body;
  assert.deepEqual(everything, {
    start: null,
    end: null,
    page: 1,
    nextPage: null,
    items: rows,
    complete: true,
  });
  const allEvent = (await getAgent(reader, "activity", 1)).activity[0];
  assert.equal(allEvent.request_url, "http://127.0.0.1:3000/api/v1/schedules?all=true");
  assert.equal(allEvent.http_status, 200);
  assert.equal(allEvent.item_count, rows.length);
  assert.ok(allEvent.fields.includes("All pages"));
  assert.ok(
    rows.every(
      (r) => !["time", "location", "tags", "notes", "links", "revision", "completed"].some((k) => k in r),
    ),
  );
  const agenda = (await call("schedules?days=7")).body;
  assert.deepEqual(agenda, (await getAgent(reader, "preview", 1, "agenda")).preview);
  assert.ok(!agenda.items.some((item) => item.title === radarTitle));
  await denied(403, "schedules?days=8");
  await denied(403, "schedules", write);
  const scheduleOnly = (await call("snapshot")).body;
  assert.ok(!("radar" in scheduleOnly.collections));
  assert.ok(!JSON.stringify(scheduleOnly).includes(radarTitle));
  assert.doesNotMatch(JSON.stringify((await call("openapi.json")).body), /radar/i);
  await denied(404, "radar");
  await changeModules(grants("read"), reader);
  const readDoc = (await call("openapi.json")).body;
  const readPaths = readDoc.paths;
  const snapshot = (await call("snapshot")).body;
  contract(readDoc).read("snapshot", snapshot);
  assert.deepEqual(snapshot.collections.schedules.items, rows);
  assert.deepEqual(Object.keys(snapshot.collections), ["schedules", ...resources().map(([path]) => path)]);
  const audit = (await getAgent(reader, "activity", 1)).activity[0];
  assert.equal(audit.request_url, "http://127.0.0.1:3000/api/v1/snapshot");
  assert.equal(audit.http_method, "GET");
  assert.equal(audit.action, "Read snapshot");
  assert.equal(
    audit.item_count,
    Object.values(snapshot.collections).reduce((n, v) => n + v.items.length, 0),
  );
  assert.ok(!JSON.stringify(audit).includes("Visible "));
  for (const [path] of resources()) {
    const listed = await call(path);
    assert.equal(listed.status, 200, path);
    assert.ok(listed.body.items.every((row) => !Object.hasOwn(row, "revision")));
    assert.ok(readPaths["/" + path].get && !readPaths["/" + path].post);
    assert.deepEqual(snapshot.collections[path].items.slice(0, 25), listed.body.items);
  }
  for (const path of moduleNames) {
    await denied(403, path, write);
    await denied(405, path, { method: "DELETE" });
  }
  await denied(400, "diary?page=1&page=2");
  assert.ok(readPaths["/radar"].get && !readPaths["/radar"].post);
  assert.ok(snapshot.collections.radar.items.some((item) => item.title === radarTitle));
  assert.ok(!JSON.stringify(snapshot).includes(radarId));
  assert.notEqual(snapshot.schemaHash, scheduleOnly.schemaHash);
  await denied(404, "secrets");
  await denied(404, "notes");
  const writer = await fresh("writer");
  await changeModules(grants("allow"), writer);
  const writeDoc = (await call("openapi.json")).body;
  const paths = writeDoc.paths;
  const api = contract(writeDoc);
  assert.ok(!paths["/wallet/bills"].post && !paths["/career/activities"].post);
  await denied(403, "wallet/bills", write);
  await denied(403, "schedules", write);
  const records = {};
  const cases = [
    ["career", { organization: "Fixture", role: "Role", track: "Placement" }, { currentStatus: "Tested" }],
    ["threads", { title: "Fixture" }, { description: "Background" }],
    ["threads/events", { kind: "email", body: "Record" }, { body: "Edited" }],
    ["threads/comments", { body: "Comment" }, { body: "Updated" }],
    ["diary", { diaryDate: "2098-11-28", body: "Synthetic private body" }, { body: "Private edit" }],
    ["diary/messages", { body: "Message" }, { body: "Message edit" }],
    ["wallet", { service: "Fixture", amount: "0", currency: "HKD" }, { plan: "Changed" }],
    [
      "wallet/balances",
      { name: "Fixture", currency: "HKD" },
      { balance: "-2.2000", balanceCheckedOn: "2098-01-01" },
    ],
    ["wallet/credit", { name: "Fixture" }, { cardType: "credit_account" }],
    ["wallet/memberships", { name: "Fixture" }, { points: "0.5000" }],
    ["wallet/benefits", { title: "Fixture" }, { rules: "Valid" }],
    ["inventory", { name: "Fixture" }, { category: "Updated" }],
  ];
  for (const [path, body, edit] of cases) {
    if (path === "threads/events") body.threadId = records.threads;
    if (path === "threads/comments") body.eventId = records["threads/events"];
    if (path === "diary/messages") body.entryId = records.diary;
    assert.ok(paths["/" + path].post && paths["/" + path + "/{id}"].patch);
    api.input(path, "post", body);
    const posted = await call(path, { method: "POST", body });
    api.validate(path, "post", 200, posted.body);
    assert.equal(posted.status, 200, "POST " + path);
    records[path] = posted.body.id;
    // Other isolated suites deliberately leave more than a page of records.
    const findRow = async () => {
      let page = 1;
      while (page) {
        const result = await call(path + "?page=" + page);
        assert.equal(result.status, 200, "GET " + path);
        api.read(path, result.body);
        const row = result.body.items.find((row) => row.id === posted.body.id);
        if (row) return row;
        page = result.body.nextPage;
      }
    };
    const row = await findRow();
    assert.ok(row?.revision, path);
    api.input(path + "/{id}", "patch", { revision: row.revision, ...edit });
    const saved = await call(path + "/" + row.id, {
      method: "PATCH",
      body: { revision: row.revision, ...edit },
    });
    assert.equal(saved.status, 200, "PATCH " + path);
    api.validate(path + "/{id}", "patch", 200, saved.body);
    const updated = await findRow();
    for (const [key, value] of Object.entries(edit)) assert.equal(updated[key], value, path + " " + key);
    assert.notEqual(updated.revision, row.revision);
  }
  const invalid = await fresh("validation");
  await changeModules({ ...grants("off"), threads: "read", wallet: "read" }, invalid);
  const partial = (await call("snapshot")).body;
  assert.ok(partial.collections["threads/comments"].items.some((r) => r.id === records["threads/comments"]));
  assert.ok(partial.collections["wallet/balances"].items.some((r) => r.id === records["wallet/balances"]));
  assert.ok(!Object.keys(partial.collections).some((path) => path.startsWith("diary")));
  assert.ok(!JSON.stringify(partial).includes("Private edit"));
  assert.ok(Object.values(partial.collections).every(({ items }) => items.every((r) => !("revision" in r))));
  await changeModules(grants("allow"), invalid);
  await denied(400, "wallet", { method: "POST", body: { service: "Incomplete", amount: "1" } });
  await denied(400, "wallet/credit", { method: "POST", body: { name: "Redacted", lastFour: "1234" } });
  await denied(400, "inventory", { method: "POST", body: { name: "A\nB" } });
  await denied(409, "diary", { method: "POST", body: { diaryDate: "2098-11-28", body: "Duplicate" } });
  await denied(400, "threads/events/" + records["threads/events"], {
    method: "PATCH",
    body: { revision: 2, threadId: records.threads },
  });
  await denied(404, "threads/comments", {
    method: "POST",
    body: { body: "Wrong parent", eventId: records.diary },
  });
  const reviewer = await fresh("review");
  await changeModules(grants("review"), reviewer);
  const profile = async (setup_notes) =>
    form({
      id: reviewer,
      revision: (await find(reviewer)).revision,
      name: "Fixture review",
      host: "Fixture host",
      runtime: "local",
      connection: "Local client",
      access_point: "Desktop",
      setup_notes,
    });
  await assert.rejects(updateAgentProfile(await profile(token)), /secret/);
  const proposal = { method: "PATCH", key: randomUUID(), body: { revision: 2, body: "Reviewed text" } };
  const entry = "diary/" + records.diary;
  const pending = await call(entry, proposal);
  assert.equal(pending.status, 202);
  assert.deepEqual(await call(entry, proposal), pending);
  await denied(409, "threads/" + records.threads, proposal);
  assert.equal((await getAgent(reviewer, "approvals", 1)).requests[0].resource, "diary");
  const beforeProfile = (await call("snapshot")).body.schemaHash;
  const draft = await profile("Synthetic private instructions");
  await updateAgentProfile(draft);
  await assert.rejects(updateAgentProfile(draft), /conflict/);
  assert.equal(
    (await getAgent(reviewer, "profile", 1)).profile.setup_notes,
    "Synthetic private instructions",
  );
  assert.ok(!JSON.stringify((await call("access")).body).includes("Synthetic private instructions"));
  assert.equal((await find(reviewer)).pending, 1);
  const diary = async () => (await call("diary")).body.items.find((row) => row.id === records.diary);
  assert.equal((await diary()).body, "Private edit");
  await change("approve", { requestId: proposal.key }, reviewer);
  assert.equal((await diary()).body, "Reviewed text");
  assert.equal(
    (await call("snapshot")).body.schemaHash,
    beforeProfile,
    "stable after profile and record changes",
  );
  assert.equal((await call(entry, proposal)).body.state, "applied");
  const next = await call(entry, {
    ...proposal,
    key: randomUUID(),
    body: { revision: 3, body: "Pending text" },
  });
  await db.query("UPDATE diary_entries SET revision=revision+1 WHERE diary_date='2098-11-28'");
  await assert.rejects(change("approve", { requestId: next.body.requestId }, reviewer), /conflict/);
  await changeModules(grants("off"), reviewer);
  assert.equal((await call("requests/" + next.body.requestId)).body.state, "cancelled");
  await denied(404, "diary");
  assert.equal((await getAgent(reviewer, "preview", 1, "diary")).preview, null);
  const log = JSON.stringify((await getAgent(reviewer, "activity", 1)).activity);
  assert.ok(!log.includes("Reviewed text") && !log.includes("Synthetic private instructions"));
  for (const [path, body] of cases.filter(([path]) => moduleNames.includes(path) && path !== "diary")) {
    await changeModules({ ...grants("off"), [path]: "review" }, reviewer);
    await denied(404, "diary");
    const submitted = await call(path, { method: "POST", body });
    assert.equal(submitted.status, 202, path);
    await change("approve", { requestId: submitted.body.requestId }, reviewer);
    assert.equal((await call("requests/" + submitted.body.requestId)).body.state, "applied");
  }
  token = await issue(reviewer);
  await change("remove-expiry", { confirm: "yes" }, reviewer);
  assert.equal((await call("access")).body.expiresAt, null);
  await assert.rejects(change("retire", {}, reviewer), /confirm/);
  const final = await call("inventory", { method: "POST", body: { name: "Pending item" } });
  assert.equal(final.status, 202);
  await change("retire", { confirm: "yes" }, reviewer);
  await denied(401, "access");
  await assert.rejects(getAgent(reviewer, "profile", 1), /not_found/);
  assert.equal(await find(reviewer), undefined);
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int n FROM agent_requests WHERE agent_id=$1 AND proposal IS NOT NULL",
        [reviewer],
      )
    ).rows[0].n,
    0,
  );
  const replacement = await createAgent("Fixture review");
  assert.notEqual(reviewer, replacement);
  assert.equal((await find(replacement)).has_key, false);
  assert.deepEqual((await find(replacement)).module_access, grants("off"));

  await checkRadarAccess({ db, fresh, call, denied, changeModules, getAgent, grants });
  await checkActivity({ db, fresh, change, call, getAgent, modules });

  if (!other) {
    await checkOpenApi({ db, modules, fresh, call, change, grants, resources });
    // Keep the oversized result in local PGlite. A denied field must not
    // consume the response budget. Count encoded bytes, not JS characters.
    const large = await fresh("large");
    await db.query(`INSERT INTO schedule_entries(id,kind,title,event_date,tags,note)
      SELECT 'large-read-'||n,'one-off','Large','2098-01-06','{}',repeat(chr(233),40000)
      FROM generate_series(1,54) n`);
    await change("save", all, large);
    assert.equal((await call("snapshot")).body.complete, true);
    await change("save", { ...all, fields: ["notes"] }, large);
    const document = await call("openapi.json");
    const overflow = contract(document.body);
    for (const [path, resource] of [
      ["snapshot", "snapshot"],
      ["schedules?all=true", "schedules-all"],
    ]) {
      const failure = await call(path);
      overflow.validate(path.split("?")[0], "get", 413, failure.body);
      assert.equal(failure.status, 413);
      assert.deepEqual(failure.body, { error: "pagination_required" });
      assert.equal(failure.schemaHash, path === "snapshot" ? document.schemaHash : undefined);
      assert.deepEqual((await getAgent(large, "preview", 1, resource)).preview, failure.body);
    }
    assert.equal((await call("schedules?page=1")).body.nextPage, 2);
    const events = (await getAgent(large, "activity", 1)).activity.filter(
      (r) => r.result === "pagination_required",
    );
    assert.equal(events.length, 2);
    assert.ok(events.every((r) => !r.read_refs.length && r.item_count === null && r.http_status === 413));
    await db.query(
      "INSERT INTO radar_items(id,title,notes) SELECT gen_random_uuid(), 'Large',repeat(chr(233),20000) FROM generate_series(1,110)",
    );
    const radarOnly = await fresh("large radar");
    await changeModules({ ...grants("off"), radar: "read" }, radarOnly);
    const largeRadar = await call("radar?all=true");
    assert.deepEqual(largeRadar, { status: 413, body: { error: "pagination_required" } });
    assert.deepEqual((await getAgent(radarOnly, "preview", 1, "radar-all")).preview, largeRadar.body);
    assert.equal((await call("radar")).body.nextPage, 2);
    await denied(413, "snapshot");
  }
}
