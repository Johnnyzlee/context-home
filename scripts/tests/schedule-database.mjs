import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { importSchedule } from "../ops/schedule-import.mjs";
import { testModules } from "./isolated-schema.mjs";

export const baseline = {
  dated: [
    { id: "past-fixture", title: "Earlier", date: "2001-01-01", tags: [] },
    { id: "month", title: "Month fixture", date: "2028-02-01", datePrecision: "month", tags: [] },
    { id: "span", title: "Span fixture", date: "2028-02-27", endsOn: "2028-03-02", tags: ["research"] },
    { id: "day", title: "Day fixture", date: "2028-02-28", tags: [] },
    { id: "last-day", title: "Last day fixture", date: "2028-03-13", tags: [] },
    { id: "outside", title: "Outside fixture", date: "2028-03-14", tags: [] },
  ],
  recurring: [
    {
      id: "confirmed",
      title: "Weekly fixture",
      time: "10:00",
      weekdays: ["tuesday"],
      status: "confirmed",
      tags: ["course"],
    },
    {
      id: "trial",
      title: "Trial fixture",
      time: "12:00",
      weekdays: ["tuesday"],
      status: "trial",
      tags: ["course"],
    },
  ],
};

export function form(values) {
  const result = new FormData();
  for (const [key, value] of Object.entries(values))
    for (const item of Array.isArray(value) ? value : [value]) result.append(key, String(item));
  return result;
}

export async function checkSchedule(a, b) {
  await a.query("BEGIN");
  try {
    await importSchedule(a, baseline);
    await a.query("COMMIT");
  } catch (e) {
    await a.query("ROLLBACK");
    throw e;
  }
  const load = testModules(a),
    other = testModules(b);
  const api = load("src/lib/schedule.ts");
  const ui = load("src/app/(knowledge)/schedule/actions.ts");
  const view = load("src/lib/schedule-completion.ts");
  const marker = "schedule-check-" + randomUUID();
  const id = "event-" + randomUUID();
  const input = {
    operation: "create",
    kind: "one-off",
    id,
    title: marker,
    time: "13:20 HKT → 18:05 JST",
    location: "Room A",
    note: "# Heading\n\n*Note* [safe](https://example.org/)",
    noteFormat: "markdown",
    tags: ["personal", "ddl"],
    customTags: ["Workshop", "Project A"],
    label: ["Event", "Other"],
    href: ["https://example.org/p?a=1&b=2#t", "https://example.org/other"],
    estimate: "March 2028",
  };
  const access = async () => (await api.scheduleItems(id))[0];
  const results = await Promise.all([
    ui.submitSchedule(form(input)),
    other("src/app/(knowledge)/schedule/actions.ts").submitSchedule(form(input)),
  ]);
  assert.deepEqual(results, [
    { location: "/schedule#schedule-one-off-" + id },
    { location: "/schedule#schedule-one-off-" + id },
  ]);
  assert.equal((await access()).month, "2028-03");
  assert.equal((await access()).note, input.note);
  assert.equal((await access()).time, input.time);
  assert.deepEqual((await access()).tags, input.tags);
  assert.deepEqual((await access()).customTags, input.customTags);
  assert.deepEqual(
    (await access()).links.map((l) => l.href),
    input.href,
  );
  const another = { ...input, id: "event-" + randomUUID() };
  assert.equal((await ui.submitSchedule(form(another))).error, "duplicate");
  assert.equal((await ui.submitSchedule(form({ ...input, title: "changed" }))).error, "conflict");
  const date = {
    operation: "date",
    kind: "one-off",
    revision: 1,
    id,
    date: "2028-02-29",
    endsOn: "2028-03-01",
    estimate: input.estimate,
  };
  await api.changeScheduleDate(form(date));
  assert.equal((await ui.submitSchedule(form(date))).error, "conflict");
  assert.equal((await access()).date, date.date);
  assert.equal((await access()).estimate, input.estimate);
  assert.deepEqual((await access()).customTags, input.customTags);
  const filtered = await view.getScheduleView(new Date("2028-03-01"), "Room Other");
  assert.deepEqual(
    filtered.upcomingEntries.map((e) => e.id),
    [id],
  );
  const edit = { ...input, operation: "edit", revision: 2, href: [input.href[1]], label: ["Changed"] };
  await api.saveSchedule(form(edit));
  await api.saveSchedule(form(edit));
  assert.equal((await access()).revision, 3);
  assert.deepEqual((await access()).links, [{ label: "Changed", href: input.href[1] }]);
  await assert.rejects(() => api.saveSchedule(form({ ...edit, note: "stale" })), { code: "conflict" });
  await assert.rejects(() => api.setCompletion(form(edit), true), { code: "conflict" });
  await api.setCompletion(form({ ...edit, revision: 3 }), true);
  assert.ok((await api.completionKeys()).has("one-off:" + id));
  const removal = { operation: "delete", kind: "one-off", id, revision: 3 };
  await assert.rejects(() => api.deleteSchedule(form(removal)), { code: "invalid" });
  await assert.rejects(() => api.deleteSchedule(form({ ...removal, revision: 1, confirm_delete: "yes" })), {
    code: "conflict",
  });
  await api.deleteSchedule(form({ ...removal, confirm_delete: "yes" }));
  assert.equal(await access(), undefined);
  assert.equal((await api.completionKeys()).size, 0);
  assert.equal((await a.query("SELECT * FROM schedule_links WHERE entry_id=$1", [id])).rows.length, 0);
  await assert.rejects(() => api.saveSchedule(form(input)), { code: "conflict" });
  const repeat = {
    ...input,
    id: "event-" + randomUUID(),
    kind: "recurring",
    weekdays: ["monday", "friday"],
    status: "trial",
    startsOn: "2028-02-29",
    weeklyEnd: "2028-03-10",
    instructor: "Instructor",
    section: "A",
    noteFormat: "plain",
  };
  await api.saveSchedule(form(repeat));
  assert.equal((await api.scheduleItems(repeat.id))[0].status, "trial");
  assert.deepEqual((await api.scheduleItems(repeat.id))[0].customTags, input.customTags);
  const overview = load("src/lib/weekly-overview.ts");
  const agenda = async () =>
    (await overview.getWeeklyOverview(new Date("2028-02-28"))).days
      .flatMap((d) => d.items)
      .filter((e) => e.title === marker);
  assert.equal((await agenda()).length, 0);
  await api.saveSchedule(form({ ...repeat, operation: "edit", revision: 1, status: "confirmed" }));
  assert.equal((await agenda()).length, 3);
  assert.ok((await agenda()).every((e) => e.badges.some((b) => b.label === "Workshop")));
  await api.deleteSchedule(form({ ...repeat, revision: 2, confirm_delete: "yes" }));
}
