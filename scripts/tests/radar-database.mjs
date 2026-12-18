import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testModules } from "./isolated-schema.mjs";

export function form(fields, dates = []) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    operation: "create",
    id: randomUUID(),
    expiration: "last",
    ...fields,
  })) {
    for (const v of [value].flat()) data.append(key, v);
  }
  for (const row of dates) {
    const { id = randomUUID(), ...rest } = row;
    data.append("dateId", id);
    for (const [key, value] of Object.entries(rest)) data.set(id + "." + key, value);
  }
  return data;
}

export async function checkRadar(a, b) {
  const load = testModules(a);
  const { radarList, radarItem, radarSuggestions, saveRadar, changeRadarState } = load("src/lib/radar.ts");
  const other = testModules(b)("src/lib/radar.ts");
  const { radarView } = load("src/lib/radar-format.ts");
  const { submitRadar } = load("src/app/(knowledge)/radar/actions.ts");
  const list = (params = {}, saved) => radarList(radarView(params), saved);
  const id = randomUUID();
  const draft = { id, title: "Radar check" };
  const results = await Promise.allSettled([saveRadar(form(draft)), other.saveRadar(form(draft))]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.find((r) => r.status === "rejected").reason.code, "conflict");
  assert.equal((await list()).items[0].group, "someday");

  const selected = randomUUID();
  const dates = [{ date: "2099-02-01" }, { id: selected, date: "2000-02-01", label: "Early cutoff" }];
  const edit = {
    ...draft,
    operation: "edit",
    revision: "1",
    category: "  Test  Gallery ",
    customTags: ["Art", "ART", "Indoor"],
    location: "Room 4",
    notes: "**note**",
    label: "Venue",
    href: "https://example.org",
    expiration: selected,
    filters: "q=venue&tab=archive&category=Test+Gallery&tag=Art&page=2&next=https://example.org",
  };
  const response = await submitRadar(form(edit, dates));
  assert.equal(
    response.location,
    "/radar?tab=archive&q=venue&category=Test+Gallery&tag=Art&page=2&saved=" + id + "#radar-" + id,
  );
  assert.deepEqual(await radarSuggestions(), {
    categories: ["Test Gallery"],
    tags: ["Art", "Indoor"],
    locations: ["Room 4"],
  });
  const matches = { q: "cutoff vENue note 4", category: "test gallery", tag: "art" };
  assert.equal((await list(matches)).items.length, 0);
  const archived = (await list({ ...matches, tab: "archive" })).items[0];
  assert.equal(archived.expired, true);
  assert.equal(archived.dates[0].id, selected);
  assert.equal(archived.links[0].label, "Venue");
  assert.equal((await list({ tab: "archive", q: "unmatched" })).items.length, 0);
  assert.equal((await list({ tab: "archive", tag: "other" })).items.length, 0);
  assert.deepEqual(await submitRadar(form(edit, dates)), { error: "conflict" });

  dates[1].date = "2099-01-30";
  await saveRadar(form({ ...edit, revision: "2" }, dates));
  assert.equal((await list()).items[0].primary.id, selected);
  await other.changeRadarState(form({ id, operation: "archive", revision: "3" }));
  await assert.rejects(saveRadar(form({ ...edit, revision: "3" }, dates)), { code: "conflict" });
  await saveRadar(form({ ...edit, revision: "4" }, dates));
  assert.equal((await list()).items.length, 0);
  assert.equal((await list({ tab: "archive" })).items[0].expired, undefined);
  await changeRadarState(form({ id, operation: "restore", revision: "5" }));
  assert.equal((await list()).items[0].group, "upcoming");
  for (const i of [1, 2]) {
    await assert.rejects(
      changeRadarState(
        form({
          id,
          operation: "delete",
          revision: i === 1 ? "6" : "5",
          confirm_delete: i === 1 ? "no" : "yes",
        }),
      ),
      { code: i === 1 ? "invalid" : "conflict" },
    );
  }
  await changeRadarState(form({ id, operation: "delete", revision: "6", confirm_delete: "yes" }));
  assert.equal(await radarItem(id), undefined);
  assert.deepEqual((await radarSuggestions()).tags, []);

  await a.query(`INSERT INTO radar_items (id,title,category,created_at)
    SELECT gen_random_uuid(),'Radar check ' || n,'Place',now() - n * interval '1 minute' FROM generate_series(1,26) n`);
  const oldest = (await list({ page: "2" })).items[0];
  const dated = await saveRadar(form({ title: "Time" }, [{ date: "2099-12-01" }]));
  const first = await list();
  assert.equal(first.items[0].id, dated);
  assert.equal(first.items[1].title, "Radar check 1");
  assert.equal(first.items.length, 25);
  assert.deepEqual(first.counts, { all: 27, upcoming: 1, someday: 26, archive: 0 });
  const located = await list({ category: "place" }, oldest.id);
  assert.equal(located.page, 2);
  assert.equal(located.items.length, 1);
  assert.equal(located.items[0].title, "Radar check 26");
  assert.equal((await list({ tab: "upcoming" }, oldest.id)).found, false);
}
