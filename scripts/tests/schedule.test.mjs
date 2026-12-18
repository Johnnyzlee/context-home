import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { renderToStaticMarkup } from "react-dom/server";
import { importSchedule } from "../ops/schedule-import.mjs";
import { sourceLoader } from "./load-source.mjs";
import { testModules } from "./isolated-schema.mjs";
import { baseline, checkSchedule, form } from "./schedule-database.mjs";

async function schema(db, prepare) {
  for (const name of [
    "002_schedule_manual_completions",
    "030_schedule_pending_dates",
    "035_schedule_entries",
    "036_schedule_custom_tags",
  ]) {
    if (name.startsWith("035")) await prepare?.(db);
    await db.exec(
      await readFile(new URL("../../database/migrations/" + name + ".sql", import.meta.url), "utf8"),
    );
  }
}

test("A synthetic schedule round-trips every field and ordered link through SQL", async () => {
  const db = new PGlite();
  try {
    await schema(db);
    const dated = [...baseline.dated, {
      id: "field-guide", date: "2028-03-01", title: "Guide", tags: ["personal"],
      links: [{ label: "Map", href: "https://example.org/map" }, { label: "Route", href: "https://example.org/route" }],
    }];
    const reference = [...dated, ...baseline.recurring];
    const result = await db.transaction((tx) => importSchedule(tx, { ...baseline, dated }));
    assert.equal(result.entries, reference.length);
    const items = await testModules(db)("src/lib/schedule.ts").scheduleItems();
    for (const [i, item] of items.entries()) {
      const original = reference[i];
      const { kind, revision, noteFormat, estimate, month, customTags, ...fields } = item;
      assert.deepEqual(customTags, []);
      assert.equal(noteFormat, "plain");
      assert.equal(revision, 1);
      assert.equal(kind, i < dated.length ? "one-off" : "recurring");
      if (original.datePrecision === "month") {
        assert.ok(month === original.date.slice(0, 7) && estimate);
        fields.date = month + "-01";
        fields.datePrecision = "month";
      }
      if (!original.links && !fields.links.length) delete fields.links;
      assert.ok(
        isDeepStrictEqual(JSON.parse(JSON.stringify(fields)), original),
        "source field mismatch at index " + i,
      );
    }
  } finally {
    await db.close();
  }
});

test("Imported overrides, origin months, typed completion timestamps and web reminders survive cutover", async () => {
  const db = new PGlite();
  const id = "pending-web-" + randomUUID();
  try {
    await schema(db, async (db) => {
      await db.query(
        "INSERT INTO schedule_pending_dates(entry_id,title,estimate,confirmed_on,revision) VALUES ('month',NULL,'Next semester','2028-02-29',5),($1,'Web reminder','',NULL,2)",
        [id],
      );
      await db.exec(
        "INSERT INTO schedule_manual_completions VALUES ('one-off','day','2028-01-01T12:12:12.123456Z')",
      );
    });
    await db.transaction((tx) => importSchedule(tx, baseline));
    const load = testModules(db),
      api = load("src/lib/schedule.ts");
    const [month] = await api.scheduleItems("month");
    assert.equal(month.date, "2028-02-29");
    assert.equal(month.estimate, "Next semester");
    assert.equal(month.revision, 5);
    assert.equal((await api.scheduleItems(id))[0].title, "Web reminder");
    assert.ok((await api.completionKeys()).has("one-off:day"));
    assert.equal(
      (
        await db.query(
          "SELECT 1 FROM schedule_manual_completions WHERE completed_at='2028-01-01T12:12:12.123456Z'",
        )
      ).rows.length,
      1,
    );
    await api.changeScheduleDate(
      form({ kind: "one-off", id: "month", revision: 5, estimate: "March 2028" }),
    );
    assert.equal((await api.scheduleItems("month"))[0].month, "2028-03");
    assert.deepEqual(await db.transaction((tx) => importSchedule(tx, baseline)), { alreadyImported: true });
    assert.equal((await api.scheduleItems("month"))[0].revision, 6);
    assert.equal(
      (await db.query("SELECT 1 FROM schedule_entries WHERE original_month='2028-02-01'")).rows.length,
      1,
    );
    await assert.rejects(() => db.exec("UPDATE schedule_pending_dates SET estimate=''"), /retired/);
    await assert.rejects(
      () => db.transaction((tx) => importSchedule(tx, { ...baseline, recurring: [] })),
      /mismatch/,
    );
  } finally {
    await db.close();
  }
});

test("Missing parent aborts the entire import without a ready marker", async () => {
  const db = new PGlite();
  try {
    await schema(db, async (db) =>
      db.exec("INSERT INTO schedule_manual_completions(entry_kind,entry_id) VALUES ('one-off','unknown')"),
    );
    await assert.rejects(() => db.transaction((tx) => importSchedule(tx, baseline)), /mismatch/);
    assert.equal((await db.query("SELECT * FROM schedule_import")).rows.length, 0);
    assert.equal((await db.query("SELECT * FROM schedule_entries")).rows.length, 0);
    assert.equal((await db.query("SELECT * FROM schedule_manual_completions")).rows.length, 1);
  } finally {
    await db.close();
  }
});

test("Real SQL for create, duplicate, quick dates, edit, replay, delete, cascades and weekly patterns", async () => {
  const db = new PGlite();
  try {
    await schema(db);
    await checkSchedule(db, db);
  } finally {
    await db.close();
  }
});

test("Hong Kong midnight, 14 days, inclusive ends, monthly reminders, completion and outages", async () => {
  const db = new PGlite();
  try {
    await schema(db);
    const load = testModules(db, () => {}, { "@/content/career": { careerActivities: [] } });
    const api = load("src/lib/schedule.ts");
    const read = load("src/lib/schedule-completion.ts").getScheduleView;
    const overview = load("src/lib/weekly-overview.ts").getWeeklyOverview;
    assert.equal((await read()).storageAvailable, false);
    await db.transaction((tx) => importSchedule(tx, baseline));
    const start = new Date("2028-02-28T15:59:59Z"),
      end = new Date("2028-02-28T16:00:00Z");
    const before = await read(start),
      after = await read(end);
    assert.ok(before.upcomingEntries.some((e) => e.id === "day"));
    assert.ok(after.pastEntries.some((e) => e.id === "day"));
    assert.ok((await read(new Date("2028-03-02"))).upcomingEntries.some((e) => e.id === "span"));
    assert.ok((await read(new Date("2028-03-03"))).pastEntries.some((e) => e.id === "span"));
    const v = await overview(end);
    assert.equal(v.startsOn, "2028-02-29");
    assert.equal(v.days.length, 14);
    assert.equal(v.monthly[0].month, "2028-02");
    assert.equal(v.itemCount, v.days.flatMap((d) => d.items).length + 1);
    assert.ok(v.days[13].items.some((i) => i.id === "one-off:last-day"));
    assert.ok(v.days.flatMap((d) => d.items).some((i) => i.kind === "recurring"));
    assert.ok(!v.days.flatMap((d) => d.items).some((i) => /trial|outside|month/.test(i.id)));
    assert.equal((await overview(new Date("2028-03-01"))).monthly.length, 0);
    const key = form({ kind: "recurring", id: "confirmed", revision: 1 });
    await api.setCompletion(key, true);
    assert.ok(!(await overview(end)).days.flatMap((d) => d.items).some((i) => i.kind === "recurring"));
    await api.setCompletion(key, false);
    const one = form({ kind: "one-off", id: "day", revision: 1 });
    await api.setCompletion(one, true);
    await api.setCompletion(one, false);
    assert.ok((await read(end)).pastEntries.some((e) => e.id === "day"));
    await assert.rejects(
      () => api.setCompletion(form({ id: "unknown", kind: "one-off", revision: 1 }), true),
      { code: "conflict" },
    );
    const Page = load("src/app/(knowledge)/schedule/page.tsx").default;
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    assert.match(html, /<details class="schedule-past" aria-label="Past one-off schedule"><summary>/);
    assert.match(html, /February 2028/);
    assert.doesNotMatch(html, /2028-02-01/);
    assert.match(html, /Add reminder/);
    const filtered = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "Earlier" }) }));
    assert.match(filtered, /Past one-off schedule" open/);
    assert.doesNotMatch(filtered, /Month fixture/);
    await db.exec("DROP TABLE schedule_manual_completions");
    assert.equal((await read()).completionStorageAvailable, false);
    assert.equal((await overview(end)).monthly.length, 1);
    await db.exec("DROP TABLE schedule_links");
    assert.equal((await overview(end)).storageAvailable, false);
    assert.match(
      renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) })),
      /Schedule unavailable/,
    );
  } finally {
    await db.close();
  }
});

test("Past one-offs and weekly patterns start collapsed and open for matching searches", async () => {
  const db = new PGlite();
  try {
    await schema(db);
    const entries = {
      dated: [baseline.dated[0]],
      recurring: baseline.recurring.map((entry) => ({ ...entry, endsOn: "2001-01-01" })),
    };
    await db.transaction((tx) => importSchedule(tx, entries));
    const Page = testModules(db)("src/app/(knowledge)/schedule/page.tsx").default;
    const render = async (q = "") => renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q }) }));
    const html = await render();
    assert.match(html, /<h2>Past commitments<\/h2>/);
    assert.match(html, /Past one-off schedule"><summary><h3>One-off commitments <span>\(1\)/);
    assert.match(html, /Past recurring schedule"><summary><h3>Recurring commitments <span>\(2\)/);
    assert.match(html, /<h4><span lang="en">Earlier<\/span><\/h4>/);
    assert.match(html, /<h4><span lang="en">Weekly fixture<\/span><\/h4>/);
    const both = await render("e");
    assert.match(both, /Past one-off schedule" open/);
    assert.match(both, /Past recurring schedule" open/);
    const filtered = await render("Weekly");
    assert.match(filtered, /Past recurring schedule" open/);
    assert.match(filtered, /Recurring commitments <span>\(1\)/);
    assert.doesNotMatch(filtered, /Past one-off schedule|Trial fixture/);
    assert.doesNotMatch(await render("missing"), /Past commitments/);
  } finally {
    await db.close();
  }
});

test("Schedule custom tags share the saved choices, preview, search and Overview", async () => {
  const db = new PGlite();
  try {
    await schema(db);
    await db.transaction((tx) => importSchedule(tx, baseline));
    const load = testModules(db, () => {}, { "@/content/career": { careerActivities: [] } });
    const api = load("src/lib/schedule.ts");
    const actions = load("src/app/(knowledge)/schedule/actions.ts");
    const editor = load("src/components/schedule-editor.tsx").ScheduleEditor;
    const edit = async (options) => renderToStaticMarkup(await editor(options));
    const input = {
      operation: "create",
      kind: "one-off",
      id: "event-" + randomUUID(),
      title: "Sample",
      date: "2028-02-29",
      time: "",
      estimate: "",
      location: "",
      note: "",
      noteFormat: "markdown",
      tags: ["research"],
      customTags: ["  Field   visit ", "FIELD VISIT", "dDl", "research activity"],
      newTag: "行程",
    };
    const preview = await actions.previewSchedule(form(input));
    const card = renderToStaticMarkup(preview.card);
    assert.match(card, /lang="zh-CN">行程/);
    assert.match(card, /schedule-tag-ddl/);
    assert.equal(card.match(/Field visit/g)?.length, 1);
    assert.doesNotMatch(await edit({}), /Field visit/);
    await api.saveSchedule(form(input));
    const [saved] = await api.scheduleItems(input.id);
    assert.deepEqual(saved.tags, ["research", "ddl"]);
    assert.deepEqual(saved.customTags, ["Field visit", "行程"]);
    assert.match(await edit({}), /name="customTags"[^>]*value="Field visit"/);
    for (const options of [{ id: input.id }, { copy: input.id }]) {
      const html = await edit(options);
      assert.equal((html.match(/<input[^>]*checked=""[^>]*value="(?:行程|Field visit)"/g) ?? []).length, 2);
    }
    const day = new Date("2028-02-29");
    const view = await load("src/lib/schedule-completion.ts").getScheduleView(day, "VISIT 行程");
    assert.deepEqual(
      view.upcomingEntries.map((e) => e.id),
      [input.id],
    );
    const agenda = await load("src/lib/weekly-overview.ts").getWeeklyOverview(day);
    const event = agenda.days[0].items.find((item) => item.id === "one-off:" + input.id);
    assert.deepEqual(
      event.badges.map((tag) => tag.label),
      ["Research Activity", "DDL", "Field visit", "行程"],
    );
    const other = {
      ...input,
      id: "event-" + randomUUID(),
      title: "Second",
      customTags: ["Field visit"],
      newTag: "",
    };
    await api.saveSchedule(form(other));
    await api.saveSchedule(form({ ...input, operation: "edit", revision: 1, customTags: [], newTag: "" }));
    assert.doesNotMatch(await edit({}), /行程/);
    assert.match(await edit({}), /Field visit/);
    await api.deleteSchedule(form({ ...other, revision: 1, confirm_delete: "yes" }));
    assert.doesNotMatch(await edit({}), /Field visit/);
    const escaped = await actions.previewSchedule(form({ ...input, newTag: "<i>text</i>" }));
    assert.match(renderToStaticMarkup(escaped.card), /&lt;i&gt;text&lt;\/i&gt;/);
  } finally {
    await db.close();
  }
});

test("Every Schedule endpoint, read and write requires Owner", async () => {
  const load = sourceLoader({
    "@/lib/auth-server": {
      requireSession: async (role) => {
        assert.equal(role, "owner");
        throw Error("owner-required");
      },
    },
  });
  for (const name of [
    "src/lib/schedule.ts",
    "src/app/(knowledge)/schedule/actions.ts",
    "src/app/(knowledge)/schedule/page.tsx",
    "src/app/(knowledge)/schedule/new/page.tsx",
    "src/app/(knowledge)/schedule/[id]/edit/page.tsx",
  ]) {
    for (const fn of Object.values(load(name)))
      await assert.rejects(() => fn(new FormData()), /owner-required/);
  }
  for (const fn of [
    load("src/lib/weekly-overview.ts").getWeeklyOverview,
    load("src/lib/schedule-completion.ts").getScheduleView,
  ])
    await assert.rejects(() => fn(), /owner-required/);
});

test("Invalid links, dates, labels and weekdays cannot be persisted", () => {
  const { scheduleDraft } = sourceLoader()("src/lib/schedule-format.ts");
  const good = {
    operation: "create",
    kind: "one-off",
    id: "test",
    title: "Fixture",
    estimate: "",
    time: "",
    location: "",
    note: "",
    noteFormat: "markdown",
  };
  for (const invalid of [
    { date: "2028-02-30" },
    { date: "2027-02-01", endsOn: "2027-01-01" },
    { title: " " },
    { label: "Link", href: "javascript:test" },
    { label: "Link", href: "https://user:pass@example.org" },
    { href: "https://example.org" },
    { tags: ["unknown"] },
    { customTags: ["  "] },
    { newTag: "x".repeat(31) },
    { customTags: ["a\u0000b"] },
    { tags: ["research"], customTags: Array.from({ length: 12 }, (_, i) => "tag " + i) },
    { kind: "recurring", weekdays: ["invalid"], status: "trial", time: "Morning" },
  ]) {
    assert.throws(() => scheduleDraft(form({ ...good, ...invalid })));
  }
});
