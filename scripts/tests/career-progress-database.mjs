import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { testModules } from "./isolated-schema.mjs";

export async function checkProgress(a, b) {
  const item = {
    id: "example-application",
    organization: "Example",
    role: "Example role",
    track: "internship",
    trackDetail: "Internship · On-site",
    location: "Example city",
    status: "preparing",
    tags: [],
    nextAction: "Initial status",
    history: [{ date: "2028-02-29", description: "Initial event" }],
  };
  const data = {
    "@/content/career": {
      careerOpportunities: [item],
      careerTrackLabels: { internship: "Internship", "full-time": "Full-time" },
    },
  };
  const client = (c) => testModules(c, undefined, data);
  const load = client(a),
    store = load("src/lib/career-progress.ts");
  const submit = (loader, form) =>
    loader("src/app/(knowledge)/career/applications/actions.ts").submitApplicationProgress(form);
  const read = async () => store.getApplicationEditor(item.id);
  const form = (editor, status) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      id: editor.opportunity.id,
      organization: editor.opportunity.organization,
      role: editor.opportunity.role,
      track: editor.opportunity.track,
      location: editor.opportunity.location ?? "",
      applicationNotes: editor.progress.notes ?? "",
      revision: editor.revision,
      baseline: editor.baseline,
      currentStatus: status,
      nextStep: "Follow up",
    }))
      fd.set(k, String(v));
    for (const e of [...editor.progress.history, { date: "2028-03-01", description: "Follow-up" }]) {
      fd.append("date", e.date);
      fd.append("description", e.description);
    }
    return fd;
  };
  const start = await read();
  assert.deepEqual(start.progress, { currentStatus: item.nextAction, nextStep: "", history: item.history });
  assert.equal(start.opportunity.track, item.trackDetail);
  assert.equal(start.opportunity.location, item.location);
  item.nextAction = "New code default";
  assert.equal((await submit(load, form(start, "Old tab"))).error, "conflict");
  const first = await read(),
    writes = [form(first, "First"), form(first, "Second")];
  const results = await Promise.all([submit(load, writes[0]), submit(client(b), writes[1])]);
  const winner = results.findIndex((x) => x.location);
  assert.ok(winner >= 0);
  assert.equal(results[1 - winner].error, "conflict");
  assert.ok((await submit(load, writes[winner])).location);
  const saved = await read();
  assert.equal(saved.revision, 1);
  assert.equal(saved.progress.history.length, 2);
  assert.equal(saved.progress.nextStep, "Follow up");
  const invalid = form(saved, "Draft");
  invalid.append("date", "2027-02-29");
  invalid.append("description", "invalid");
  assert.equal((await submit(load, invalid)).error, "invalid-input");
  const unexpected = form(saved, "Bad");
  unexpected.set("unexpectedField", "Injected");
  assert.equal((await submit(load, unexpected)).error, "invalid-input");
  const valid = form(saved, "Updated");
  valid.set("description", "Changed earlier event");
  valid.set("date", "2028-02-28");
  valid.set("organization", "Edited registry organization");
  valid.set("track", "Part-time · Remote");
  valid.set("role", "Edited registry role");
  valid.set("location", "Updated city");
  assert.ok((await submit(load, valid)).location);
  const late = form(saved, "Stale");
  assert.equal((await submit(load, late)).error, "conflict");
  item.organization = "New label";
  item.history = [];
  item.nextAction = "Changed registry again";
  const after = await client(b)("src/lib/career-progress.ts").getApplicationCards();
  assert.equal(after.cards.length, 1);
  assert.equal(after.cards[0].opportunity.organization, "Edited registry organization");
  assert.equal(after.cards[0].opportunity.role, "Edited registry role");
  assert.equal(after.cards[0].opportunity.track, "Part-time · Remote");
  assert.equal(after.cards[0].opportunity.location, "Updated city");
  assert.deepEqual(after.cards[0].progress, {
    currentStatus: "Updated",
    nextStep: "Follow up",
    history: [{ date: "2028-02-28", description: "Changed earlier event" }],
  });
  const missing = form(saved, "Unknown");
  missing.set("id", "unknown");
  assert.equal((await submit(load, missing)).error, "not-found");
  assert.equal((await a.query("SELECT 1 FROM career_application_progress")).rowCount, 1);
  const webId = "web-" + randomUUID();
  const newForm = () => {
    const fd = new FormData();
    for (const [key, value] of Object.entries({
      id: webId,
      organization: "Fixture organization",
      role: "Fixture role",
      track: "Summer intern",
      location: "",
      currentStatus: "Draft",
      nextStep: "Review",
      date: "2028-02-28",
      description: "First update",
    }))
      fd.set(key, value);
    return fd;
  };
  const create = (loader, fd) =>
    loader("src/app/(knowledge)/career/applications/actions.ts").submitNewApplication(fd);
  for (const [field, value] of [
    ["id", item.id],
    ["location", "x".repeat(301)],
    ["href", "https://example.invalid/retired"],
    ["deadline", "2030-01-01"],
    ["track", " "],
    ["role", " "],
  ]) {
    const invalid = newForm();
    invalid.set(field, value);
    assert.equal((await create(load, invalid)).error, "invalid-input");
  }
  const location = "/career#career-opportunity-" + webId;
  const concurrent = await Promise.all([create(load, newForm()), create(client(b), newForm())]);
  assert.deepEqual(concurrent, [{ location }, { location }]);
  const again = client(b)("src/lib/career-progress.ts");
  const cards = await again.getApplicationCards();
  assert.deepEqual(
    cards.cards.map((c) => c.opportunity.id),
    [webId, item.id],
  );
  const editor = await again.getApplicationEditor(webId);
  assert.equal(editor.opportunity.organization, "Fixture organization");
  assert.equal(editor.opportunity.location, undefined);
  assert.equal(editor.progress.history.length, 1);
  assert.equal(editor.opportunity.track, "Summer intern");
  const update = form(editor, "Interview confirmed");
  update.set("track", "日常实习 · Part-time");
  update.set("location", "Remote · UTC+8");
  update.set("nextStep", "");
  update.set("id", webId);
  assert.ok((await submit(load, update)).location);
  assert.deepEqual(await create(client(b), newForm()), { location });
  const changed = newForm();
  changed.set("role", "Different role");
  assert.equal((await create(load, changed)).error, "conflict");
  const refreshed = await again.getApplicationEditor(webId);
  assert.equal(refreshed.progress.currentStatus, "Interview confirmed");
  assert.equal(refreshed.progress.history.length, 2);
  assert.equal(refreshed.revision, 2);
  assert.equal(refreshed.opportunity.track, "日常实习 · Part-time");
  assert.equal(refreshed.opportunity.location, "Remote · UTC+8");
  assert.equal(refreshed.progress.nextStep, "");
  assert.equal(
    (await a.query("SELECT 1 FROM career_web_applications WHERE creation_hash IS NOT NULL")).rowCount,
    1,
  );
  assert.equal((await a.query("SELECT 1 FROM career_application_progress")).rowCount, 2);
  const withNotes = form(refreshed, "Interview notes");
  withNotes.set("id", webId);
  withNotes.set("applicationNotes", "Overall notes");
  withNotes.set("location", "");
  assert.ok((await submit(load, withNotes)).location);
  const annotated = await again.getApplicationEditor(webId);
  assert.equal(annotated.progress.notes, "Overall notes");
  assert.equal(annotated.opportunity.location, undefined);
  const oldShape = form(annotated, "Old form");
  oldShape.append("entryNotes", "Legacy note");
  assert.equal((await submit(load, oldShape)).error, "invalid-input");
  const del = (editor, id) => {
    const d = new FormData();
    d.set("id", id);
    d.set("revision", String(editor.revision));
    d.set("deleteProof", editor.deleteProof);
    return load("src/app/(knowledge)/career/applications/actions.ts").submitDeleteApplication(d);
  };
  const other = newForm(),
    otherId = "web-" + randomUUID();
  other.set("id", otherId);
  other.set("role", "Same organization, other role");
  assert.ok((await create(load, other)).location);
  assert.equal((await del(refreshed, webId)).error, "conflict");
  assert.ok((await del(annotated, webId)).location);
  assert.ok((await del(annotated, webId)).location);
  assert.equal((await create(load, newForm())).error, "conflict");
  assert.equal((await submit(load, withNotes)).error, "conflict");
  assert.ok((await again.getApplicationEditor(otherId)).opportunity);
  await assert.rejects(again.getApplicationEditor(webId), { code: "not-found" });
  const dead = (await a.query("SELECT * FROM career_application_progress WHERE application_id=$1", [webId]))
    .rows[0];
  assert.deepEqual(
    [dead.current_status, dead.next_step, dead.history, dead.application_notes, dead.deleted],
    ["", "", [], null, true],
  );
  assert.equal(
    (await a.query("SELECT 1 FROM career_web_applications WHERE application_id=$1", [webId])).rowCount,
    0,
  );
  // Rows saved by the previous form have NULL location; only the exact known
  // combined text is split. Explicit clearing and custom Track text win.
  const legacyTrack = item.trackDetail + " · " + item.location;
  await a.query("UPDATE career_web_applications SET location=NULL,track=$2 WHERE application_id=$1", [
    item.id,
    legacyTrack,
  ]);
  const legacy = await read();
  assert.equal(legacy.opportunity.track, item.trackDetail);
  assert.equal(legacy.opportunity.location, item.location);
  const clear = form(legacy, "Reviewed");
  clear.set("track", legacyTrack);
  clear.set("location", "");
  assert.ok((await submit(load, clear)).location);
  const explicit = await read();
  assert.equal(explicit.opportunity.track, legacyTrack);
  assert.equal(explicit.opportunity.location, undefined);
  const registryEditor = await read();
  item.role = "Renamed test role";
  assert.equal((await del(registryEditor, item.id)).error, "conflict");
  assert.ok((await del(await read(), item.id)).location);
  assert.equal(
    (await again.getApplicationCards()).cards.some((c) => c.opportunity.id === item.id),
    false,
  );
  const fresh = { ...item, id: "unopened-test-application" };
  data["@/content/career"].careerOpportunities.push(fresh);
  const unfetched = await again.getApplicationEditor(fresh.id);
  const edit = form(unfetched, "Concurrent");
  edit.set("id", fresh.id);
  const [deleted, edited] = await Promise.all([del(unfetched, fresh.id), submit(client(b), edit)]);
  assert.equal([deleted, edited].filter((r) => r.location).length, 1);
  if (edited.location) assert.ok((await del(await again.getApplicationEditor(fresh.id), fresh.id)).location);
  assert.equal((await submit(client(b), edit)).error, "conflict");
  await assert.rejects(client(b)("src/lib/career-progress.ts").getApplicationEditor(fresh.id), {
    code: "not-found",
  });
  console.log(
    "Passed: unified registry and web profile edits, free-text tracks, optional fields, permanent web and registry deletion, races, stale retries and sibling preservation.",
  );
  console.log(
    "Passed: web application create, concurrent retry, list, reload, progress edit and durable creation receipt.",
  );
  console.log(
    "Passed: baseline, concurrent first saves, atomic timeline edits, retry, stale and invalid forms, persistence across registry changes.",
  );
}
