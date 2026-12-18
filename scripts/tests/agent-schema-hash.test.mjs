import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { sourceLoader } from "./load-source.mjs";

const load = sourceLoader();
const { scopedOpenApi } = load("src/lib/agents/openapi.ts");
const { closedPolicy, optionalFields } = load("src/lib/agents/policy.ts");
const { levelsFor, moduleAccess, moduleNames } = load("src/lib/agents/modules.ts");
const schedule = { ...closedPolicy, read: "all", fields: optionalFields };
const access = moduleAccess({ career: "read" });

test("OpenAPI hashes cover exact UTF-8 JSON and the documented response headers", () => {
  const { body, schemaHash } = scopedOpenApi(schedule, access);
  assert.equal(schemaHash, createHash("sha256").update(body, "utf8").digest("hex"));
  assert.ok(!body.includes(schemaHash));
  const { paths } = JSON.parse(body);
  const snapshot = paths["/snapshot"].get.responses;
  const schema = snapshot[200].content["application/json"].schema;
  assert.ok(schema.required.includes("schemaHash"));
  for (const response of [snapshot[200], snapshot[413], paths["/openapi.json"].get.responses[200]]) {
    const header = response.headers["OpenAPI-SHA256"];
    assert.equal(header.required, true);
    assert.deepEqual(header.schema, schema.properties.schemaHash);
  }
  assert.ok(!paths["/access"].get.responses[200].headers);
  assert.deepEqual(scopedOpenApi(structuredClone(schedule), moduleAccess({ career: "read", diary: "off" })), {
    body,
    schemaHash,
  });
});

test("Schedule policy and each module level affect the scoped document hash", () => {
  const { schemaHash } = scopedOpenApi(schedule, access);
  for (const change of [
    { read: "window" },
    { read: "own" },
    { days: 14 },
    { create: "review" },
    { update: "allow" },
    { ownOnly: false },
    ...optionalFields.map((field) => ({ fields: optionalFields.filter((f) => f !== field) })),
  ]) {
    assert.notEqual(scopedOpenApi({ ...schedule, ...change }, access).schemaHash, schemaHash);
  }
  for (const name of moduleNames) {
    const levels = Object.keys(levelsFor(name));
    const hashes = levels.map((level) => scopedOpenApi(schedule, moduleAccess({ [name]: level })).schemaHash);
    assert.equal(new Set(hashes).size, levels.length, name);
  }
});

test("An edit to a visible field description invalidates that document even at the same version", () => {
  const { guides } = load("src/lib/agents/openapi/fields.ts");
  const updated = structuredClone(guides);
  updated.career.fields.organization = "Updated guidance for a résumé recipient.";
  const revised = sourceLoader({ "@/lib/agents/openapi/fields": { guides: updated } })(
    "src/lib/agents/openapi.ts",
  );
  const before = scopedOpenApi(schedule, access);
  const after = revised.scopedOpenApi(schedule, access);
  assert.equal(JSON.parse(before.body).info.version, JSON.parse(after.body).info.version);
  assert.notEqual(before.schemaHash, after.schemaHash);
  const hidden = moduleAccess({});
  assert.deepEqual(scopedOpenApi(schedule, hidden), revised.scopedOpenApi(schedule, hidden));
});
