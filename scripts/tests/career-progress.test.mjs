import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { sourceLoader } from "./load-source.mjs";

test("application actions and data operations require Owner before storage access", async () => {
  for (const role of ["guest", null]) {
    let accessed = false;
    const load = sourceLoader({
      "@/lib/auth-server": {
        requireSession: async (r) => {
          if (r !== role) throw Error("owner-required");
        },
      },
      "@/lib/database-config": {
        isDemo: () => false,
        databaseConnection() {
          accessed = true;
        },
      },
    });
    const s = load("src/lib/career-progress.ts");
    for (const f of [
      s.getApplicationCards,
      s.getApplicationEditor,
      s.saveApplicationProgress,
      s.createApplication,
      s.deleteApplication,
      load("src/app/(knowledge)/career/applications/actions.ts").submitDeleteApplication,
      load("src/app/(knowledge)/career/applications/actions.ts").submitNewApplication,
      load("src/app/(knowledge)/career/applications/actions.ts").submitApplicationProgress,
    ])
      await assert.rejects(() => f(new FormData()), /owner-required/);
    assert.equal(accessed, false);
  }
});

test("source switch refuses unreconciled data and freezes the former editor without deleting records", async () => {
  const db = new PGlite();
  const sql = (name) =>
    readFile(new URL("../../database/migrations/" + name + ".sql", import.meta.url), "utf8");
  try {
    for (const name of ["002_schedule_manual_completions", "019_planning_records", "020_planning_deletion"])
      await db.exec(await sql(name));
    const migrate = await sql("021_career_application_progress");
    await db.exec(
      `INSERT INTO planning_records(kind,entry_id,payload) VALUES('document','test','{"id":"test"}')`,
    );
    await assert.rejects(() => db.exec("BEGIN;" + migrate + "COMMIT;"), /legacy-planning-review-required/);
    await db.exec("ROLLBACK");
    assert.equal((await db.query("SELECT 1 FROM planning_records")).rows.length, 1);
    await db.exec("DELETE FROM planning_records");
    await db.exec("BEGIN;" + migrate + "COMMIT;");
    await assert.rejects(() => db.exec("DELETE FROM planning_records"), /legacy-planning-editor-retired/);
    assert.equal((await db.query("SELECT 1 FROM career_application_progress")).rows.length, 0);
  } finally {
    await db.close();
  }
});

test("registry application IDs stay outside the namespace for web applications", () => {
  const { careerOpportunities } = sourceLoader({})("src/content/career.ts");
  assert.ok(careerOpportunities.every(({ id }) => !id.startsWith("web-")));
});

test("cards and editors order backdated updates by date and retain the order of ties", () => {
  const { newestUpdatesFirst } = sourceLoader()("src/lib/career-timeline.ts");
  const entries = ["2028-01-01", "2028-03-01", "2028-03-01", "2028-02-01"].map((date, index) => ({
    date,
    index,
  }));
  assert.deepEqual(
    newestUpdatesFirst(entries).map((row) => row.index),
    [1, 2, 3, 0],
  );
  assert.equal(entries[0].index, 0);
});

test("application text keeps line breaks, punctuation and isolated safe links", () => {
  const { applicationNoteLinks } = sourceLoader()("src/lib/wallet-note-links.ts");
  const input =
    "材料：https://example.com/a，和 [笔记](https://example.com/b_(c))。\n(https://example.com/a_(b)). http://example.org/x;https://example.org/y";
  const parts = applicationNoteLinks(input);
  assert.deepEqual(
    parts.filter((x) => x.href).map((x) => x.href),
    [
      "https://example.com/a",
      "https://example.com/b_(c)",
      "https://example.com/a_(b)",
      "http://example.org/x",
      "https://example.org/y",
    ],
  );
  assert.equal(parts.map((x) => x.text).join(""), input.replace("[笔记](https://example.com/b_(c))", "笔记"));
  for (const source of [
    "[bad](javascript:alert(1))",
    "https://name:pass@example.com/x",
    "[local](/relative)",
    "![image](https://example.org/a)",
    "`https://example.com`",
  ])
    assert.deepEqual(applicationNoteLinks(source), [{ text: source }]);
});

test("an unavailable deletion state hides Pipeline cards", async () => {
  const load = sourceLoader({
    "@/lib/auth-server": { requireSession: async () => {} },
    "@/lib/database-config": { isDemo: () => false, databaseConnection: () => undefined },
  });
  assert.deepEqual(await load("src/lib/career-progress.ts").getApplicationCards(), {
    available: false,
    cards: [],
  });
});

test("migration retains legacy update notes, date, order, whitespace, receipts and track labels", async () => {
  const db = new PGlite();
  const sql = (name) =>
    readFile(new URL("../../database/migrations/" + name + ".sql", import.meta.url), "utf8");
  try {
    await db.exec(
      "CREATE TABLE career_application_progress(application_id text PRIMARY KEY,current_status text NOT NULL,next_step text NOT NULL,history jsonb NOT NULL,revision integer NOT NULL DEFAULT 1)",
    );
    await db.exec(await sql("022_career_web_applications"));
    await db.exec(await sql("023_career_application_notes_and_deletion"));
    const id = "web-00000000-0000-4000-8000-000000000001";
    const body = "a".repeat(20000),
      notes = "b".repeat(19998) + "\n ";
    const timeline = [
      { date: "2030-01-01", description: body, notes },
      { date: "2029-01-01", description: "Unchanged" },
    ];
    await db.query(
      "INSERT INTO career_application_progress(application_id,current_status,next_step,history,application_notes) VALUES ($1,'Active','',$2,'Overall')",
      [id, JSON.stringify(timeline)],
    );
    await db.query(
      "INSERT INTO career_web_applications(application_id,organization,role_title,track,creation_hash) VALUES($1,'Example','Role','internship',$2)",
      [id, "a".repeat(64)],
    );
    await db.exec(await sql("024_unified_pipeline_fields"));
    const [row] = (
      await db.query(
        "SELECT * FROM career_application_progress JOIN career_web_applications USING(application_id)",
      )
    ).rows;
    assert.deepEqual(row.history, [
      { date: timeline[0].date, description: body + "\n\n" + notes },
      timeline[1],
    ]);
    assert.deepEqual(
      [row.revision, row.application_notes, row.application_id, row.track, row.creation_hash],
      [2, "Overall", id, "Internship", "a".repeat(64)],
    );
  } finally {
    await db.close();
  }
});

test("retired fields migrate once, preserving long notes, literal links and empty applications", async () => {
  const db = new PGlite();
  const sql = (name) =>
    readFile(new URL("../../database/migrations/" + name + ".sql", import.meta.url), "utf8");
  try {
    await db.exec(
      "CREATE TABLE career_application_progress(application_id text PRIMARY KEY,current_status text NOT NULL DEFAULT '',next_step text NOT NULL DEFAULT '',history jsonb NOT NULL DEFAULT '[]',revision integer NOT NULL DEFAULT 1)",
    );
    await db.exec(await sql("022_career_web_applications"));
    await db.exec(await sql("023_career_application_notes_and_deletion"));
    await db.exec(await sql("024_unified_pipeline_fields"));
    const url = "https://example.com/a_(b)?x=1&y=2",
      date = "2028-02-29",
      long = "x".repeat(20000),
      existing = "原文。 [资料](" + url + ")。\n" + date;
    const input = [
      [long, date, url, long + "\n\nDeadline: " + date + "\nSource: " + url],
      [existing, date, url, existing],
      [
        "Longer link https://example.com/base/sub",
        null,
        "https://example.com/base",
        "Longer link https://example.com/base/sub\n\nSource: https://example.com/base",
      ],
      [null, null, null, null],
      [null, null, url, "Source: " + url],
    ];
    for (const [i, [notes, d, u]] of input.entries()) {
      const id = "example-" + i;
      await db.query(
        "INSERT INTO career_application_progress(application_id,application_notes) VALUES($1,$2)",
        [id, notes],
      );
      await db.query(
        "INSERT INTO career_web_applications(application_id,organization,role_title,track,deadline,source_url) VALUES($1,'Fixture','Example','Internship',$2,$3)",
        [id, d, u],
      );
    }
    await db.exec(await sql("025_pipeline_location_and_notes"));
    const rows = (
      await db.query(
        "SELECT application_notes,revision,track,location,source_url,deadline FROM career_application_progress JOIN career_web_applications USING(application_id) ORDER BY application_id",
      )
    ).rows;
    for (const [i, r] of rows.entries()) {
      assert.equal(r.application_notes, input[i][3]);
      assert.equal(r.revision, input[i][1] || input[i][2] ? 2 : 1);
      assert.equal(r.track, "Internship");
      assert.equal(r.location, null);
      assert.equal(r.source_url, null);
      assert.equal(r.deadline, null);
    }
  } finally {
    await db.close();
  }
});

test("Passed groups web and registry cards without losing progress or allowing stale changes", async () => {
  const db = new PGlite();
  try {
    const apply = async (name) => {
      const sql = await readFile(
        new URL("../../database/migrations/" + name + ".sql", import.meta.url),
        "utf8",
      );
      await db.exec("BEGIN;" + sql + "COMMIT;");
    };
    for (const name of [
      "002_schedule_manual_completions",
      "019_planning_records",
      "020_planning_deletion",
      "021_career_application_progress",
      "022_career_web_applications",
      "023_career_application_notes_and_deletion",
      "024_unified_pipeline_fields",
      "025_pipeline_location_and_notes",
    ])
      await apply(name);
    const web = "web-00000000-0000-4000-8000-000000000001";
    await db.query(
      "INSERT INTO career_application_progress(application_id,current_status,next_step,history,application_notes) VALUES ($1,'Applied','Check later','[]','My note')",
      [web],
    );
    await db.query(
      "INSERT INTO career_web_applications(application_id,organization,role_title,track,creation_hash) VALUES($1,'Example','Web role','Internship',$2)",
      [web, "b".repeat(64)],
    );
    await apply("029_pipeline_passed");
    const original = {
      id: "fixture",
      organization: "Example",
      role: "Registry role",
      tags: [],
      track: "internship",
      nextAction: "Review",
      notes: "Useful",
      history: [{ date: "2028-01-01", description: "Initial" }],
    };
    const load = sourceLoader({
      "@/lib/auth-server": { requireSession: async (role) => assert.equal(role, "owner") },
      "@/lib/database-config": { isDemo: () => false, databaseConnection: () => "isolated" },
      "@/content/career": {
        careerOpportunities: [original],
        careerTrackLabels: { internship: "Internship" },
      },
      "@/lib/sql-client": {
        sqlClient: () => ({ query: async (sql, args) => (await db.query(sql, args)).rows }),
      },
      "./pipeline-group.module.css": { group: "group", choices: "choices" },
    });
    const { getApplicationCards, getApplicationEditor, deleteApplication } = load(
      "src/lib/career-progress.ts",
    );
    const { submitApplicationProgress: save, submitNewApplication: create } =
      load("src/app/(knowledge)/career/applications/actions.ts");
    const form = ({ opportunity, progress, revision, baseline }, passed) => {
      const fd = new FormData();
      for (const name of ["id", "organization", "role", "track", "location"])
        fd.set(name, opportunity[name] ?? "");
      if (passed !== undefined) fd.set("passed", String(passed));
      fd.set("revision", String(revision));
      fd.set("baseline", baseline);
      fd.set("currentStatus", progress.currentStatus);
      fd.set("nextStep", progress.nextStep);
      fd.set("applicationNotes", progress.notes ?? "");
      for (const event of progress.history) {
        fd.append("date", event.date);
        fd.append("description", event.description);
      }
      return fd;
    };
    const oldWeb = await getApplicationEditor(web);
    const registry = await getApplicationEditor(original.id);
    assert.equal(oldWeb.passed, false);
    assert.equal(registry.passed, false);
    assert.equal((await save(form(oldWeb, "invalid"))).error, "invalid-input");
    const invalid = form(registry, true);
    invalid.append("passed", "false");
    assert.equal((await save(invalid)).error, "invalid-input");
    invalid.set("passed", "true");
    invalid.set("baseline", "altered");
    assert.equal((await save(invalid)).error, "conflict");
    assert.ok((await save(form(registry, true))).location);
    // An identical save can be retried. A different group on a stale revision cannot.
    assert.ok((await save(form(registry, true))).location);
    assert.equal((await save(form(registry, false))).error, "conflict");
    original.nextAction = "Different";
    original.history = [];
    const changed = (await getApplicationCards()).cards;
    assert.deepEqual(changed[1].progress, registry.progress);
    assert.equal(changed[1].passed, true);
    const { PipelineCards } = load("src/components/pipeline-cards.tsx");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup(PipelineCards({ cards: changed }));
    assert.match(
      html,
      /Web role.*>Edit<.*<details class="career-activity-history" id="career-passed"><summary><span>Passed<\/span><span>1<\/span><\/summary>.*Registry role.*>Edit</,
    );
    assert.doesNotMatch(html, /<form|Mark as passed|Move to active|name="passed"/);
    const { ApplicationDetailsFields } = load("src/components/application-details-fields.tsx");
    const passedEditor = await getApplicationEditor(original.id);
    assert.equal(passedEditor.passed, true);
    for (const props of [{}, { details: passedEditor.opportunity, passed: passedEditor.passed }]) {
      const fields = renderToStaticMarkup(ApplicationDetailsFields(props));
      assert.match(fields, /<legend>Pipeline group<\/legend>/);
      const radios = fields.match(/<input type="radio"[^>]*>/g);
      assert.equal(radios.length, 2);
      assert.ok(radios.every((r) => r.includes('name="passed"')));
      assert.deepEqual(radios.filter((r) => r.includes("checked")), [radios[props.passed ? 1 : 0]]);
      assert.ok(radios[0].includes('value="false"') && radios[1].includes('value="true"'));
    }
    assert.ok((await save(form(passedEditor, false))).location);
    const update = form(oldWeb, true);
    update.set("role", "Updated role");
    update.set("nextStep", "Updated step");
    assert.ok((await save(update)).location);
    const final = (await getApplicationCards()).cards;
    assert.deepEqual(final.map((x) => x.passed), [true, false]);
    assert.equal(final[0].opportunity.role, "Updated role");
    assert.deepEqual(final[0].progress, { ...oldWeb.progress, nextStep: "Updated step" });
    assert.deepEqual(final[1].progress, registry.progress);
    const legacy = form(await getApplicationEditor(web));
    legacy.set("location", "Updated location");
    assert.ok((await save(legacy)).location);
    const editor = await getApplicationEditor(web);
    assert.equal(editor.passed, true);
    assert.equal(editor.opportunity.location, "Updated location");
    assert.equal(editor.revision, 3);
    const del = new FormData();
    del.set("id", web);
    del.set("revision", String(editor.revision));
    del.set("deleteProof", editor.deleteProof);
    await deleteApplication(del);
    assert.equal((await save(form(editor, false))).error, "conflict");
    assert.equal((await getApplicationCards()).cards.length, 1);

    const draft = form(oldWeb);
    draft.delete("baseline");
    draft.delete("revision");
    const activeId = web.slice(0, -1) + "2";
    draft.set("id", activeId);
    assert.ok((await create(draft)).location);
    assert.equal((await getApplicationEditor(activeId)).passed, false);
    draft.set("passed", "false");
    assert.ok((await create(draft)).location);
    draft.set("passed", "true");
    assert.equal((await create(draft)).error, "conflict");
    const passedId = web.slice(0, -1) + "3";
    draft.set("id", passedId);
    assert.ok((await create(draft)).location);
    assert.ok((await create(draft)).location);
    assert.equal((await getApplicationEditor(passedId)).passed, true);
  } finally {
    await db.close();
  }
});
