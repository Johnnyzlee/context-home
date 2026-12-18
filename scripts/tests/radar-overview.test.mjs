import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import { PGlite } from "@electric-sql/pglite";
import { form } from "./radar-database.mjs";
import { testModules } from "./isolated-schema.mjs";

const reference = new Date("2027-01-01T00:30:00+08:00");
const schedule = {
  storageAvailable: true,
  completionStorageAvailable: true,
  activeRecurringEntries: [],
  pendingEntries: [],
  upcomingEntries: [
    { id: "one", date: "2027-01-02", title: "Meeting", time: "19:58", tags: [], customTags: [] },
  ],
};
const sources = {
  "@/lib/schedule-completion": { getScheduleView: async () => schedule },
  "@/content/career": {
    careerActivities: [
      { id: "call", date: "2027-01-02", title: "Conversation", time: "20:00", kind: "call" },
    ],
    careerActivityLabels: { call: "Call" },
  },
};

test("Owner Overview combines all visible milestones with Schedule and Career on a 14-day Hong Kong clock", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      await readFile(new URL("../../database/migrations/040_radar_items.sql", import.meta.url), "utf8"),
    );
    const load = testModules(db, undefined, sources);
    const { saveRadar, changeRadarState } = load("src/lib/radar.ts");
    const { getWeeklyOverview } = load("src/lib/weekly-overview.ts");
    const cutoff = randomUUID();
    const id = await saveRadar(
      form(
        {
          title: "Conference",
          category: "Academic",
          customTags: ["Academic", "radar", "Papers"],
          notes: "**Review**",
          expiration: cutoff,
          label: "Website",
          href: "https://example.org",
        },
        [
          { date: "2026-12-27", endDate: "2027-01-03", label: "Window" },
          { date: "2027-01-01", endTime: "23:59", zone: "AoE", label: "Deadline", id: cutoff },
          { date: "2027-01-02", endTime: "19:59", label: "Second cutoff" },
          { date: "2027-01-02", time: "19:59", label: "Too late" },
          { date: "2027-01-10", label: "Not tracking" },
        ],
      ),
    );
    await saveRadar(
      form({ title: "Music" }, [
        { date: "2026-12-31", time: "09:00", zone: "UTC", label: "Opening" },
        { date: "2027-01-01", time: "10:00", label: "Tickets" },
        { date: "2027-01-14", time: "23:59", label: "Show" },
        { date: "2027-01-15", time: "00:00", label: "Outside" },
      ]),
    );
    const archived = await saveRadar(form({ title: "Archived" }, [{ date: "2027-01-01" }]));
    await changeRadarState(form({ operation: "archive", id: archived, revision: 1 }));
    await saveRadar(form({ title: "Expired" }, [{ date: "2027-01-01", endTime: "00:30" }]));
    await saveRadar(form({ title: "Someday", expiration: "never" }, [{ date: "2026-12-31" }]));
    await saveRadar(form({ title: "Undated" }));

    const agenda = await getWeeklyOverview(reference);
    assert.equal(agenda.radarStorageAvailable, true);
    assert.equal(agenda.itemCount, 8);
    assert.equal(agenda.days[0].items.length, 3);
    assert.match(agenda.days[0].items[0].time, /Ongoing/);
    assert.match(agenda.days[0].items[1].time, /Started 2026-12-31 17:00 HKT/);
    assert.match(agenda.days[0].items[2].time, /Tickets/);
    assert.deepEqual(
      agenda.days[1].items.map((i) => i.kind),
      ["one-off", "radar", "radar", "career"],
    );
    const submission = agenda.days[1].items.find((i) => i.id.endsWith(cutoff));
    assert.match(submission.time, /Deadline · By 19:59 HKT · 2027-01-01 23:59 AoE/);
    assert.deepEqual(
      submission.badges.map((b) => b.label),
      ["Radar", "Academic", "Papers"],
    );
    assert.equal(submission.note, "Review");
    assert.equal(submission.detailsHref, "/radar?item=" + id + "#radar-" + id);
    assert.equal(submission.externalHref, "https://example.org");
    assert.equal(agenda.days[13].date, "2027-01-14");
    assert.match(agenda.days[13].items[0].time, /Show/);

    const { WeeklyOverviewAgenda } = load("src/components/weekly-overview.tsx");
    const html = renderToStaticMarkup(WeeklyOverviewAgenda(agenda));
    assert.equal(html.match(/Open Radar/g).length, 6);
    assert.doesNotMatch(html, /Expired|Someday|Not tracking|Archived|Undated|Too late|Outside/);
    const after = await getWeeklyOverview(new Date("2027-01-02T19:59:00+08:00"));
    assert.ok(!after.days.flatMap((d) => d.items).some((i) => i.title === "Conference"));

    const noSchedule = await testModules(db, undefined, { "@/content/career": sources["@/content/career"] })(
      "src/lib/weekly-overview.ts",
    ).getWeeklyOverview(reference);
    assert.equal(noSchedule.storageAvailable, false);
    assert.equal(noSchedule.itemCount, 7);
    await db.exec("DROP TABLE radar_items");
    const offline = await getWeeklyOverview(reference);
    assert.equal(offline.radarStorageAvailable, false);
    assert.equal(offline.itemCount, 2);
  } finally {
    await db.close();
  }
});
