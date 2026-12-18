import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./load-source.mjs";

const seed = sourceLoader()("src/content/demo-seed.ts");
const { createWorkspace, visible, editCard, shareFile, newAgent, setAgent, request, decide, plus, say } =
  sourceLoader({ "../src/content/demo-seed": seed })("demo/model.ts");

const fresh = () => createWorkspace("2026-12-26");
const includes = (s, a, id, now = 0) => visible(s, a, now).some((c) => c.id === id);

test("browser demo: actions and approvals are local to each new workspace", () => {
  const a = fresh(),
    b = fresh();
  const changed = editCard(a, { id: "custom", area: "schedule", title: "Study group", date: a.today });
  const first = decide(changed, "renewals", true);
  assert.equal(first.pending.length, 2);
  assert.equal(b.pending.length, 3);
  assert.equal(a.pending.length, 3);
  assert.ok(includes(first, "hermes", "custom"));
  assert.ok(!includes(b, "hermes", "custom"));
  assert.ok(includes(first, "hermes", "renewals"));
  assert.ok(!includes(first, "hermes", "bill"));
  assert.ok(includes(first, "muse", "bill"));
  assert.ok(!includes(first, "muse", "renewals"));
  assert.ok(!includes(b, "hermes", "renewals"));
  assert.equal(first.cards.find((c) => c.id === "renewals").date, "2027-01-04");
  assert.equal(decide(first, "renewals", true), first);
  assert.deepEqual(fresh(), b);
});
test("browser demo: a calendar preview drops all unapproved fields, including owner notes", () => {
  const s = fresh();
  const review = visible(s, "dou", 0).find((c) => c.id === "plan3");
  assert.deepEqual(Object.keys(review).sort(), ["area", "date", "id", "time", "title"]);
  assert.equal(review.time, "15:00");
  assert.equal(say(review.title, true), "团队设计评审");
  assert.ok(!includes(s, "dou", "station"));
  assert.ok(includes(s, "hermes", "station"));
  const a = s.agents.find((a) => a.id === "dou");
  const updated = setAgent(s, { ...a, policy: { ...a.policy, fields: ["time", "location"] } });
  assert.equal(say(visible(updated, "dou", 0).find((c) => c.id === "plan3").place, false), "Studio A");
  assert.ok(!JSON.stringify(visible(updated, "dou", 0)).includes("draft budget"));
  assert.equal(decide(updated, "prep", true), updated);
  assert.ok(visible(s, "grok", 0).every((c) => c.area === "career"));
  assert.ok(s.agents.every((a) => !includes(s, a.id, "journal")));
});
test("browser demo: direct, denied and proposed writes use calendar policy", () => {
  let s = fresh();
  const a = newAgent("test", "Test");
  s = setAgent(s, a);
  const event = { area: "schedule", title: "Record", id: "custom", date: s.today, source: a.id };
  assert.deepEqual(visible(s, a.id, 0), []);
  assert.equal(request(s, event, ""), s);
  assert.equal(request(s, { ...event, source: "dou", place: "Private" }, ""), s);
  assert.equal(request(s, { ...event, source: "dou", date: plus(s.today, 7) }, ""), s);
  const pending = request(s, { ...event, source: "muse" }, "demo");
  assert.equal(pending.pending.length, 4);
  assert.ok(!includes(pending, "hermes", event.id));
  assert.deepEqual(decide(pending, event.id, false).cards, s.cards);
  const approved = decide(pending, event.id, true);
  assert.ok(includes(approved, "hermes", event.id));
  assert.ok(!includes(approved, "muse", event.id));
  const direct = request(s, { ...event, source: "hermes", detail: "Do not copy this" }, "");
  assert.ok(includes(direct, "hermes", event.id));
  assert.equal(direct.cards.find((c) => c.id === event.id).detail, undefined);
  const disabled = setAgent(pending, { ...s.agents.find((x) => x.id === "muse"), active: false });
  assert.deepEqual(visible(disabled, "muse", 0), []);
  assert.equal(decide(disabled, event.id, true), disabled);
});
test("browser demo: sharing is limited to the selected agent, file and time", () => {
  const shared = shareFile(fresh(), "file1", "hermes", 500);
  assert.ok(includes(shared, "hermes", "file1", 500));
  assert.ok(!includes(shared, "muse", "file1", 500));
  assert.ok(!includes(shared, "hermes", "file2", 500));
  assert.ok(!includes(shared, "hermes", "file1", 3600500));
  const file = shared.cards.find((c) => c.id === "file1");
  const replaced = editCard(shared, { ...file, detail: "new file" });
  assert.ok(!includes(replaced, "hermes", "file1", 600));
  const revoked = shareFile(shared, "file1", "hermes", 850, true);
  assert.ok(!includes(revoked, "hermes", "file1", 850));
});
