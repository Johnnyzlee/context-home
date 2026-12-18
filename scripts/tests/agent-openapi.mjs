import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";

// The root for local JSON Pointers is the OpenAPI document, even when
// validating just one request body or one nested snapshot record.
export function contract(doc) {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  ajv.addFormat(
    "date",
    (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
  ajv.addFormat("date-time", (value) => value.includes("T") && Number.isFinite(Date.parse(value)));
  ajv.addFormat("uuid", /^[0-9a-f-]{36}$/);
  const root = "https://example.invalid/api/v1/openapi.json";
  ajv.addSchema(doc, root);
  const cache = new Map();
  function validate(path, method, status, data, expected = true) {
    const operation = doc.paths["/" + path]?.[method];
    assert.ok(operation, method + " " + path);
    const base = "#/paths/~1" + path.replaceAll("/", "~1") + "/" + method;
    const pointer = status
      ? (operation.responses[status]?.$ref ?? base + "/responses/" + status)
      : base + "/requestBody";
    if (!cache.has(pointer)) {
      cache.set(pointer, ajv.compile({ $ref: root + pointer + "/content/application~1json/schema" }));
    }
    const check = cache.get(pointer);
    assert.equal(
      check(data),
      expected,
      method + " " + path + " " + (status || "input") + " " + ajv.errorsText(check.errors),
    );
  }
  return {
    read: (path, body, expected) => validate(path, "get", 200, body, expected),
    input: (path, method, body, expected) => validate(path, method, undefined, body, expected),
    validate,
  };
}

function checkDescriptions(doc) {
  const ids = new Set();
  function visit(schema) {
    if (schema.$ref) {
      let target = doc;
      for (const part of schema.$ref.slice(2).split("/"))
        target = target[part.replaceAll("~1", "/").replaceAll("~0", "~")];
      assert.ok(target, schema.$ref);
      return;
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      assert.ok(child.description?.trim(), key);
      visit(child);
    }
    if (schema.items) visit(schema.items);
  }
  for (const methods of Object.values(doc.paths)) {
    for (const op of Object.values(methods)) {
      assert.ok(op.summary && op.description && op.operationId && !ids.has(op.operationId));
      ids.add(op.operationId);
      for (const p of op.parameters) assert.ok(p.description, p.name);
      if (op.requestBody) visit(op.requestBody.content["application/json"].schema);
      for (const r of Object.values(op.responses)) visit(r.$ref ? r : r.content["application/json"].schema);
    }
  }
  for (const schema of Object.values(doc.components.schemas)) visit(schema);
  for (const response of Object.values(doc.components.responses))
    visit(response.content["application/json"].schema);
}

// Runs after the normal write fixtures, only inside the disposable PGlite suite.
export async function checkOpenApi({ db, modules, fresh, call, change, grants, resources }) {
  const career = {
    careerOpportunities: [
      {
        id: "fixture-app",
        organization: "Example",
        role: "Test",
        trackDetail: "Sample",
        history: [{ date: "2098-01-01", description: "Sample step" }],
      },
    ],
    careerActivities: [
      { id: "fixture-short", title: "Sample event", kind: "other", date: "2098-01-01" },
      {
        id: "fixture-long",
        title: "Sample range",
        kind: "interview",
        date: "2098-01-02",
        endsOn: "2098-01-03",
        location: "Test site",
        time: "Morning",
        note: "Example",
        status: "tentative",
      },
    ],
  };
  const load = modules(db, career);
  const handler = load("src/lib/agents/api.ts").agentRequest;
  const { optionalFields, closedPolicy } = load("src/lib/agents/policy.ts");
  const who = await fresh("document");
  const read = async (path) => {
    const response = await call(path, { handler });
    assert.equal(response.status, 200, path);
    return response.body;
  };
  const noGrants = await read("openapi.json");
  assert.deepEqual(Object.keys(noGrants.paths).sort(), ["/access", "/openapi.json", "/requests/{requestId}"]);
  contract(noGrants).read("access", await read("access"));
  await change("permissions", { ...closedPolicy, targets: "own", create: "review", ...grants("off") }, who);
  const createOnly = await read("openapi.json");
  assert.deepEqual(Object.keys(createOnly.paths["/schedules"]), ["post"]);
  assert.ok(!createOnly.paths["/snapshot"]);
  await db.exec(
    [
      "INSERT INTO radar_items(id,title) VALUES(gen_random_uuid(),'Synthetic interest')",
      "INSERT INTO quant_companies(id,name) VALUES(gen_random_uuid(),'Sample business')",
      "INSERT INTO quant_positions(id,company_id,title,track,status) SELECT gen_random_uuid(),id,'Opening','intern','listed' FROM quant_companies LIMIT 1",
      "INSERT INTO quant_materials(id,company_id,title,body) SELECT gen_random_uuid(),id,'Material','Sample' FROM quant_companies LIMIT 1",
      "INSERT INTO thread_events(id,thread_id,kind,from_status,to_status) SELECT gen_random_uuid(),id,'status','active','closed' FROM workspace_threads LIMIT 1",
      "INSERT INTO wallet_subscription_history(id,subscription_id,title) SELECT gen_random_uuid(),id,'History' FROM wallet_subscriptions LIMIT 1",
      "INSERT INTO wallet_account_topups(id,account_id,event_date,record_type,description) SELECT gen_random_uuid(),id,'2098-01-01','other','Sample' FROM wallet_accounts LIMIT 1",
      "INSERT INTO wallet_card_bills(id,card_id,bill_month,amount,currency) SELECT gen_random_uuid(),id,'2098-01',2,'HKD' FROM wallet_cards LIMIT 1",
      "INSERT INTO wallet_card_repayments(id,bill_id,paid_on,amount) SELECT gen_random_uuid(),id,'2098-01-01',1 FROM wallet_card_bills LIMIT 1",
      "INSERT INTO schedule_links(entry_id,position,label,href) VALUES ('agent-weekly',1,'Sample','https://example.invalid/')",
    ].join(";\n"),
  );
  const full = {
    read: "all",
    days: 7,
    fields: optionalFields,
    create: "review",
    update: "allow",
    targets: "visible",
  };
  await change("permissions", { ...full, ...grants("review"), radar: "read" }, who);
  const doc = await read("openapi.json");
  checkDescriptions(doc);
  const api = contract(doc);
  api.read("openapi.json", doc);
  api.read("access", await read("access"));
  const snapshot = await read("snapshot");
  api.read("snapshot", snapshot);
  assert.equal(snapshot.schemaHash, createHash("sha256").update(JSON.stringify(doc)).digest("hex"));
  const missingHash = structuredClone(snapshot);
  delete missingHash.schemaHash;
  api.read("snapshot", missingHash, false);
  for (const invalid of ["", "a".repeat(63), "F".repeat(64), null]) {
    api.read("snapshot", { ...snapshot, schemaHash: invalid }, false);
  }
  const agenda = await read("schedules?days=7&page=1");
  api.read("schedules", agenda);
  assert.ok(agenda.items.some((item) => item.revision));
  api.read("schedules", { ...agenda, complete: true }, false);
  const paths = ["schedules", ...resources().map(([path]) => path)];
  assert.deepEqual(Object.keys(snapshot.collections), paths);
  for (const path of paths) {
    const group = snapshot.collections[path];
    assert.ok(group.items.length > 0, "Missing fixture for " + path);
    const page = await read(path);
    api.read(path, page);
    assert.deepEqual(group.items.slice(0, 25), page.items, path);
    const schema = doc.paths["/" + path].get.responses[200].content["application/json"].schema;
    const item = schema.properties.items.items;
    // Catch optional documented fields that are never in the projection too.
    const projected = path === "schedules" ? [...group.items, ...agenda.items] : group.items;
    const actual = new Set(projected.flatMap(Object.keys));
    assert.deepEqual(new Set(Object.keys(item.properties)), actual, path);
  }
  const copy = structuredClone(snapshot);
  delete copy.collections["career/activities"].items[0].date;
  api.read("snapshot", copy, false);
  api.read("snapshot", { ...snapshot, complete: false }, false);
  const withRevision = structuredClone(snapshot);
  withRevision.collections.schedules.items[0].revision = 1;
  api.read("snapshot", withRevision, false);
  const activityPage = await read("career/activities");
  activityPage.items[1].location = null;
  api.read("career/activities", activityPage, false);
  const invalidQuery = await call("schedules?all=true&page=2", { handler });
  assert.equal(invalidQuery.status, 400);
  api.validate("schedules", "get", 400, invalidQuery.body);
  api.read("schedules", await read("schedules?all=true"));
  const body = { title: "Synthetic entry", date: "2098-01-01", time: "09:00" };
  api.input("schedules", "post", body);
  api.input("schedules", "post", { ...body, date: "2098-02-30" }, false);
  api.input("schedules/{id}", "patch", { revision: 1, time: "" });
  api.input("schedules/{id}", "patch", { revision: 1 }, false);
  api.input("threads/events", "post", { threadId: "a".repeat(64), kind: "status", body: "Test" }, false);
  api.input("threads/events/{id}", "patch", { threadId: "a".repeat(64), revision: 1 }, false);
  api.input("wallet", "post", { service: "Example", amount: 2 }, false);
  api.input("wallet", "post", { service: "Example", amount: "2.33333" }, false);
  const key = randomUUID();
  const pending = await call("schedules", { handler, key, method: "POST", body });
  assert.equal(pending.status, 202);
  api.validate("schedules", "post", 202, pending.body);
  api.read("requests/{requestId}", await read("requests/" + key));
  api.read("requests/{requestId}", { ...pending.body, id: "a".repeat(64) }, false);

  // A subset must not advertise hidden operations, even through snapshot pointers.
  await change(
    "permissions",
    { ...closedPolicy, read: "own", targets: "own", fields: ["time"], ...grants("off"), career: "read" },
    who,
  );
  const limited = await read("openapi.json");
  const subset = contract(limited);
  checkDescriptions(limited);
  assert.doesNotMatch(
    JSON.stringify(limited),
    /radar|diary|wallet|inventory|threads|fixture-long|Sample range/i,
  );
  assert.ok(Object.values(limited.paths).every((methods) => Object.keys(methods).join() === "get"));
  subset.read("access", await read("access"));
  const small = await read("snapshot");
  subset.read("snapshot", small);
  assert.equal(small.schemaHash, createHash("sha256").update(JSON.stringify(limited)).digest("hex"));
  assert.notEqual(small.schemaHash, snapshot.schemaHash);
  assert.deepEqual(small.collections.schedules.items, []);
  assert.ok(!("revision" in small.collections.career.items[0]));
  subset.read("snapshot", snapshot, false);
  const entry =
    limited.paths["/schedules"].get.responses[200].content["application/json"].schema.properties.items.items;
  assert.deepEqual(Object.keys(entry.properties).sort(), ["date", "endsOn", "id", "kind", "time", "title"]);
  subset.read("requests/{requestId}", await read("requests/" + key));
}
