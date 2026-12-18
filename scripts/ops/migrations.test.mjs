import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { importSchedule } from "./schedule-import.mjs";
import { applyMigrations } from "./migrations.mjs";

test("empty and legacy schemas converge without adopting untracked data", async () => {
  const db = new PGlite();
  // The server driver permits multiple SQL commands in an unparameterized call.
  const client = {
    query: (sql, params) => (params || /^SELECT/i.test(sql) ? db.query(sql, params) : db.exec(sql)),
  };
  const ledger = async () =>
    (await db.query("SELECT name,sha256 FROM context_home_migrations ORDER BY name")).rows;
  try {
    await db.exec(
      "CREATE SCHEMA untracked; SET search_path TO untracked; CREATE TABLE existing(id integer)",
    );
    await assert.rejects(() => applyMigrations(client), /migration-ledger-mismatch/);
    await db.exec("CREATE SCHEMA fresh; SET search_path TO fresh");
    const count = await applyMigrations(client, undefined, { after: importSchedule });
    assert.equal((await db.query("SELECT * FROM schedule_import")).rows.length, 1);
    assert.equal((await db.query("SELECT * FROM schedule_entries")).rows.length, 0);
    await db.exec("INSERT INTO schedule_entries(id,kind,title,tags) VALUES ('example','one-off','Existing entry','{}')");
    await applyMigrations(client, undefined, { after: importSchedule });
    assert.equal((await db.query("SELECT title FROM schedule_entries")).rows[0].title, "Existing entry");
    const expected = await ledger();
    assert.equal(expected.length, count);
    assert.ok(expected.every((r) => /^[a-f0-9]{64}$/.test(r.sha256)));
    await applyMigrations(client);
    assert.deepEqual(await ledger(), expected);

    await db.exec(
      "CREATE SCHEMA legacy; SET search_path TO legacy; CREATE TABLE context_home_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const { name } of expected.slice(0, 4)) {
      await db.exec(
        await readFile(new URL("../../database/migrations/" + name, import.meta.url), "utf8"),
      );
      await db.query("INSERT INTO context_home_migrations(name) VALUES ($1)", [name]);
    }
    await db.exec(
      "INSERT INTO diary_entries(id,diary_date,body,revision) VALUES(gen_random_uuid(),'2028-02-29','Fixture',7)",
    );
    await applyMigrations(client);
    assert.deepEqual(await ledger(), expected);
    assert.deepEqual((await db.query("SELECT revision,child_revision,body FROM diary_entries")).rows, [
      { revision: 7, child_revision: 1, body: "Fixture" },
    ]);
    await db.exec("UPDATE context_home_migrations SET sha256=repeat('a',64) WHERE name='001_diary.sql'");
    await assert.rejects(() => applyMigrations(client), /migration-ledger-mismatch/);
  } finally {
    await db.close();
  }
});
