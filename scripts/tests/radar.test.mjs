import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import parser from "next/dist/compiled/node-html-parser/index.js";
import { renderToStaticMarkup } from "react-dom/server";
import { sourceLoader } from "./load-source.mjs";
import { checkRadar, form } from "./radar-database.mjs";

const load = sourceLoader();
const { resolveDate, radarPhase, compareDates } = load("src/lib/radar-dates.ts");
const { radarFields, radarRevision } = load("src/lib/radar-fields.ts");
const { radarView } = load("src/lib/radar-format.ts");
function point(date, extra = {}) {
  return resolveDate({
    id: randomUUID(),
    date,
    time: "",
    endTime: "",
    endDate: "",
    label: "",
    zone: "",
    ...extra,
  });
}
function phase(dates, iso, expiration = "last", archived = null) {
  return radarPhase(
    { dates: [...dates].sort(compareDates), expiration, archived, created: 1 },
    Date.parse(iso),
  );
}

test("Radar uses local calendar boundaries including AoE, leap days and DST", () => {
  const hk = point("2028-02-29");
  const aoe = point("2028-02-29", { zone: "AoE" });
  assert.equal(hk.until, Date.parse("2028-02-29T16:00Z"));
  assert.equal(aoe.until, Date.parse("2028-03-01T12:00Z"));
  assert.equal(phase([hk, aoe], "2028-02-29T16:00Z").primary.id, aoe.id);
  assert.equal(phase([aoe], "2028-03-01T11:59:59.999Z").group, "current");
  assert.equal(phase([aoe], "2028-03-01T12:00Z").expired, true);
  const ny = { zone: "America/New_York" };
  for (const [date, hours] of [
    ["2026-03-08", 23],
    ["2026-11-01", 25],
  ]) {
    const d = point(date, ny);
    assert.equal(d.until - d.start, hours * 3600000);
  }
  assert.throws(() => point("2026-03-08", { ...ny, time: "02:30" }), { code: "zone" });
  assert.throws(() => point("2026-11-01", { ...ny, time: "01:30" }), { code: "zone" });
});

test("Radar advances across milestones, respects explicit cutoffs and keeps undated interests", () => {
  const start = point("2027-03-01", { time: "10:00" });
  const deadline = point("2027-03-01", { endTime: "17:00" });
  const performance = point("2027-04-01", { time: "19:00" });
  const dates = [start, performance, deadline];
  assert.equal(phase(dates, "2027-02-25T12:00Z").primary.id, start.id);
  assert.equal(phase(dates, "2027-03-01T01:00Z").primary.id, start.id);
  assert.equal(phase(dates, "2027-03-01T02:00Z").primary.id, deadline.id);
  assert.equal(phase([start], "2027-03-01T02:00Z").group, "current");
  assert.equal(phase(dates, "2027-03-01T08:59Z", deadline.id).next, undefined);
  assert.equal(phase(dates, "2027-03-01T09:00Z", deadline.id).expired, true);
  assert.equal(phase(dates, "2027-03-01T16:00Z").primary.id, performance.id);
  assert.equal(phase(dates, "2027-04-01T16:00Z", "never").group, "someday");
  assert.equal(phase([], "2027-04-01T16:00Z").group, "someday");
  assert.equal(phase(dates, "2027-02-25T12:00Z", "last", 10).rank, -10);
});

test("Radar ranks overlapping periods by end and expires after the latest end, not the last start", () => {
  const long = point("2027-01-01", { endDate: "2027-02-15" });
  const short = point("2027-01-15", { time: "09:00", endTime: "12:00" });
  const later = point("2027-01-17");
  const cutoff = point("2027-01-15", { endTime: "17:00" });
  const chosen = phase([long, cutoff, later], "2027-01-15T06:00Z", cutoff.id);
  assert.equal(chosen.primary.id, cutoff.id);
  assert.equal(chosen.next, undefined);
  const dates = [long, short, later];
  const entry = phase(dates, "2027-01-15T02:00Z");
  assert.equal(entry.primary.id, short.id);
  assert.equal(entry.rank, short.until);
  assert.equal(entry.next.id, later.id);
  assert.equal(phase(dates, "2027-01-15T04:00Z").primary.id, long.id);
  assert.equal(phase(dates, "2027-02-01T00:00Z").primary.id, long.id);
  assert.equal(phase(dates, "2027-02-15T16:00Z").expired, true);
});

test("Radar accepts title only and rejects invalid fields, dangling selections and forged date hints", () => {
  const base = { title: "  Test  " };
  const id = randomUUID();
  assert.equal(radarFields(form(base)).title, "Test");
  assert.equal(
    radarFields(form(base, [{ date: "2028-02-29", until: 0 }])).dates[0].until,
    Date.parse("2028-02-29T16:00Z"),
  );
  for (const fields of [
    { title: " " },
    { title: "a".repeat(241) },
    { expiration: id },
    { expiration: ["never", "last"] },
    { label: "", href: "https://name:password@example.org/" },
    { label: "", href: "javascript:alert(1)" },
    { label: "title" },
    { customTags: ["\0"] },
    { customTags: Array.from({ length: 13 }, (_, i) => "tag" + i) },
  ]) {
    assert.throws(() => radarFields(form({ ...base, ...fields })));
  }
  for (const row of [
    { date: "2027-02-29" },
    { date: "" },
    { time: "24:00" },
    { time: "11:00", endTime: "11:00" },
    { time: "12:00", endTime: "01:00" },
    { endDate: "2026-01-01" },
    { zone: "Mars/Olympus" },
    { id: "bad" },
  ]) {
    assert.throws(() => radarFields(form(base, [{ date: "2027-03-01", ...row }])));
  }
  assert.throws(
    () => radarFields(form(base, [{ date: "2027-01-01" }, { date: "2027-01-02", zone: "Mars/Olympus" }])),
    { code: "zone", dateIndex: 1 },
  );
  const row = { id, date: "2027-03-02" };
  assert.throws(() => radarFields(form(base, [row, row])));
  assert.throws(() =>
    radarFields(
      form(
        base,
        Array.from({ length: 41 }, () => ({ date: row.date })),
      ),
    ),
  );
  for (const revision of [0, -1, 1.2, "00", "2147483648"])
    assert.throws(() => radarRevision(form({ revision })));
});

test("Every Radar page, action and exported store operation independently requires Owner", async () => {
  const guarded = sourceLoader({
    "@/lib/auth-server": {
      requireSession: async (role) => {
        assert.equal(role, "owner");
        throw new Error("owner-required");
      },
    },
  });
  for (const operation of [
    ...Object.values(guarded("src/lib/radar.ts")),
    guarded("src/app/(knowledge)/radar/actions.ts").submitRadar,
    ...["", "new/", "[id]/edit/"].map((p) => guarded("src/app/(knowledge)/radar/" + p + "page.tsx").default),
  ])
    await assert.rejects(operation({}), /owner-required/);
});

test("Radar escapes user text, renders inert Markdown and protects links", () => {
  const { RadarCard } = load("src/components/radar-ui.tsx");
  const item = {
    ...radarFields(
      form({
        title: "<script>hello</script>",
        notes: "**bold** ![bad](https://example.org/pixel) <script>unsafe</script>",
        label: "Details",
        href: "https://example.org",
      }),
    ),
    group: "someday",
    created: 0,
    archived: null,
    id: randomUUID(),
    revision: 1,
  };
  const html = renderToStaticMarkup(RadarCard({ item, view: radarView({}), now: 0 }));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<script|<img|example.org\/pixel/);
});

test("Radar migration, real queries, filters, retries, archiving and revisions in PGlite", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      await readFile(new URL("../../database/migrations/040_radar_items.sql", import.meta.url), "utf8"),
    );
    await checkRadar(db, db);
  } finally {
    await db.close();
  }
});

test("The Radar editor keeps the selected deadline when date rows change order", async () => {
  const id = randomUUID();
  const cutoff = randomUUID();
  const input = form(
    {
      title: "Sample workshop",
      customTags: ["Workshop", "Test"],
      expiration: cutoff,
      label: "Website",
      href: "https://example.org",
      notes: "**Review**",
    },
    [
      { date: "2099-07-03", endDate: "2099-07-07" },
      { id: cutoff, date: "2099-06-29", endTime: "23:59", zone: "AoE" },
    ],
  );
  const item = { id, ...radarFields(input), revision: 2, archived: null };
  const { RadarEditor } = sourceLoader({
    "@/lib/radar": {
      radarItem: async () => item,
      radarSuggestions: async () => ({ categories: [], locations: [], tags: item.tags }),
    },
  })("src/components/radar-editor.tsx");
  const view = radarView({ tab: "upcoming", q: "Sample", page: "2" });
  const editor = parser.parse(renderToStaticMarkup(await RadarEditor({ id, view })));
  const rows = editor.querySelectorAll(".radar-date-row");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('input[name="dateId"]').getAttribute("value"), cutoff);
  assert.equal(editor.querySelectorAll('input[name="expiration"][checked]').length, 1);
  assert.equal(rows[0].querySelector('input[name="expiration"][checked]').getAttribute("value"), cutoff);
  assert.equal(rows[0].querySelector('input[name$=".endTime"]').getAttribute("value"), "23:59");
  assert.equal(rows[0].querySelector('input[name$=".zone"]').getAttribute("value"), "AoE");
  assert.equal(editor.querySelectorAll('input[name="customTags"][checked]').length, 2);
  assert.equal(editor.querySelector('input[name="href"]').getAttribute("value"), "https://example.org");
  assert.equal(editor.querySelector("textarea").text, "**Review**");
  assert.equal(
    editor.querySelector('input[name="filters"]').getAttribute("value"),
    "tab=upcoming&q=Sample&page=2",
  );
});

test("Radar retries a concurrent list edit without mixing old dates and new details", async () => {
  const id = randomUUID();
  let reads = 0;
  const { radarList } = sourceLoader({
    "@/lib/auth-server": { requireSession: async (role) => assert.equal(role, "owner") },
    "@/lib/database-config": { databaseConnection: () => "postgres://isolated.invalid" },
    "@/lib/sql-client": {
      sqlClient: () => ({
        query: async (sql) => {
          if (sql.includes("WHERE id = ANY")) return [{ id, revision: 2, notes: "New notes" }];
          reads++;
          return [
            {
              id,
              revision: reads,
              title: "Version " + reads,
              dates: [],
              created: 1,
              archived: null,
              expiration: "last",
            },
          ];
        },
      }),
    },
  })("src/lib/radar.ts");
  const page = await radarList(radarView({}));
  assert.equal(page.items[0].title, "Version 2");
  assert.equal(page.items[0].notes, "New notes");
  await assert.rejects(radarList(radarView({})), { code: "unavailable" });
  assert.equal(reads, 4);
});
