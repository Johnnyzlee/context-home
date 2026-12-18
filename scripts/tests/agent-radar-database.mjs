import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { contract } from "./agent-openapi.mjs";
import { testModules } from "./isolated-schema.mjs";
import { form } from "./radar-database.mjs";

export async function checkRadarAccess({ db, fresh, call, denied, changeModules, getAgent, grants }) {
  const id = await fresh("radar");
  const preview = async (path) => (await getAgent(id, "preview", 1, path)).preview;
  const get = async (path) => {
    const response = await call(path);
    assert.equal(response.status, 200, path);
    return response.body;
  };
  const save = (level) => changeModules({ ...grants("off"), radar: level }, id);
  const legacy = grants("off");
  delete legacy.radar;
  await changeModules(legacy, id);
  for (const invalid of ["review", "allow", ["read", "read"]]) {
    await assert.rejects(save(invalid), /invalid_request/);
  }
  const before = await get("openapi.json");
  assert.doesNotMatch(JSON.stringify(before), /radar/i);
  await denied(404, "radar");
  await denied(404, "radar?all=true");
  assert.equal(await preview("radar"), null);
  assert.equal(await preview("radar-all"), null);

  await save("read");
  await changeModules(legacy, id);
  assert.equal((await get("access")).modules.radar, "read");
  await denied(403, "schedules");
  await denied(404, "career");
  const doc = await get("openapi.json");
  assert.deepEqual(Object.keys(doc.paths["/radar"]), ["get"]);
  assert.ok(!doc.paths["/radar/{id}"] && !doc.paths["/schedules"]);
  const api = contract(doc);
  const radar = testModules(db)("src/lib/radar.ts");
  const cutoff = randomUUID();
  const expired = await radar.saveRadar(
    form(
      {
        title: "Early cutoff",
        category: "Exhibition",
        location: "Main hall",
        customTags: ["Art", "Indoor"],
        label: "Venue",
        href: "https://example.org/visit",
        notes: "**Optional**",
        expiration: cutoff,
      },
      [
        { id: cutoff, label: "Deadline", date: "2000-01-31", endTime: "23:59", zone: "AoE" },
        { date: "2099-01-01" },
      ],
    ),
  );
  const archived = await radar.saveRadar(
    form({ title: "Manual archive", expiration: "never" }, [{ date: "2099-02-01" }]),
  );
  await radar.changeRadarState(form({ operation: "archive", id: archived, revision: "1" }));
  await radar.saveRadar(form({ title: "No expiry", expiration: "never" }, [{ date: "2000-02-01" }]));
  await radar.saveRadar(
    form({ title: "Ongoing" }, [{ date: "2000-01-01", endDate: "2099-01-01", zone: "UTC" }]),
  );
  await db.query(
    "INSERT INTO radar_items(id,title) SELECT gen_random_uuid(),'Idea '||n FROM generate_series(1,52) n",
  );
  // Other workspace checks can leave fixtures in this disposable schema.
  // Compare every page against the entire ordered set, including those rows.
  const { rows: expected } = await db.query(
    "SELECT encode(sha256(convert_to(id::text, 'UTF8')), 'hex') AS id FROM radar_items ORDER BY created_at DESC,radar_items.id",
  );
  const first = await get("radar");
  assert.deepEqual(await preview("radar"), first);
  const items = [];
  let page = first;
  for (;;) {
    api.read("radar", page);
    items.push(...page.items);
    assert.ok(items.length <= expected.length);
    if (page.nextPage === null) break;
    assert.equal(page.items.length, 25);
    assert.equal(page.nextPage, page.page + 1);
    const next = await get("radar?page=" + page.nextPage);
    assert.equal(next.page, page.nextPage);
    page = next;
  }
  assert.ok(page.page >= 3);
  assert.deepEqual(
    items.map((item) => item.id),
    expected.map((row) => row.id),
  );
  const all = await get("radar?all=true");
  assert.deepEqual(all, { items, page: 1, nextPage: null, complete: true });
  assert.deepEqual(await preview("radar-all"), all);
  const log = (await getAgent(id, "activity", 1)).activity[0];
  assert.ok(log.request_url.endsWith("/api/v1/radar?all=true") && !log.url_redacted);
  assert.equal(log.item_count, all.items.length);
  assert.ok(!JSON.stringify(log).includes("Early cutoff"));
  api.read("radar", all);
  api.read("radar", { ...all, page: 2 }, false);
  api.read("radar", { ...all, complete: false }, false);
  const snapshot = await get("snapshot");
  api.read("snapshot", snapshot);
  assert.deepEqual(Object.keys(snapshot.collections), ["radar"]);
  assert.deepEqual(snapshot.collections.radar.items, all.items);
  assert.deepEqual(await preview("snapshot"), snapshot);
  const find = (title) => all.items.find((r) => r.title === title);
  const item = find("Early cutoff");
  assert.equal(item.status, "expired");
  assert.equal(item.archivedAt, null);
  assert.equal(item.expiration, item.dates[0].id);
  assert.equal(item.expiresAt, "2000-02-01T11:59:00.000Z");
  assert.equal(item.dates[0].untilMs, item.dates[0].startMs);
  assert.equal(item.dates[0].zone, "AoE");
  assert.equal(item.dates.length, 2);
  assert.ok(item.dates.every((d) => !d.active));
  assert.equal(item.notes, "**Optional**");
  assert.deepEqual(item.tags, ["Art", "Indoor"]);
  assert.deepEqual(item.links, [{ label: "Venue", href: "https://example.org/visit" }]);
  assert.equal(item.location, "Main hall");
  assert.equal(item.category, "Exhibition");
  assert.equal(find("Manual archive").status, "archived");
  assert.ok(find("Manual archive").archivedAt && !find("Manual archive").dates[0].active);
  assert.equal(find("No expiry").status, "someday");
  assert.equal(find("Idea 1").expiresAt, null);
  assert.equal(find("Ongoing").status, "current");
  assert.ok(find("Ongoing").dates[0].active);
  for (const raw of [expired, archived, cutoff]) assert.ok(!JSON.stringify(snapshot).includes(raw));
  const bad = structuredClone(item);
  bad.dates[0].id = cutoff;
  api.read("radar", { ...first, items: [bad] }, false);
  for (const query of [
    "all",
    "all=false",
    "all=1",
    "all=true&page=1",
    "all=true&all=true",
    "days=7",
    "page=0",
    "page=1&page=2",
  ]) {
    await denied(400, "radar?" + query);
  }
  await denied(403, "radar", { method: "POST", body: { title: "Denied" } });
  await denied(403, "radar/" + item.id, { method: "PATCH", body: { title: "Denied", revision: 1 } });
  await denied(405, "radar/" + item.id, { method: "DELETE" });
  await save("off");
  assert.deepEqual(await get("openapi.json"), before);
  await denied(404, "radar");
  await denied(403, "snapshot");
}
