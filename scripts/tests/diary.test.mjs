import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { sourceLoader } from "./load-source.mjs";

function fixture() {
  let role = "owner",
    handler = async () => [],
    calls = 0;
  const sql = (strings, ...values) => {
    calls++;
    return handler(strings.join("?"), values);
  };
  sql.query = (query, values) => {
    calls++;
    return handler(query, values);
  };
  const denial = new Error("owner-required");
  const load = sourceLoader({
    "@/lib/auth-server": {
      requireSession: async (required) => {
        if (role !== required) throw denial;
      },
    },
    "@/lib/database-config": {
      databaseConnection: () => "synthetic-connection",
    },
    "@/lib/sql-client": { sqlClient: () => sql },
    "next/cache": { revalidatePath() {} },
    "next/navigation": {
      redirect: (location) => {
        throw new Error(`redirect:${location}`);
      },
    },
  });
  return {
    dal: load("src/lib/diary.ts"),
    actions: load("src/app/(knowledge)/diary/actions.ts"),
    role: (value) => {
      role = value;
    },
    handle: (fn) => {
      handler = fn;
    },
    calls: () => calls,
    denial,
  };
}
const form = (values) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values))
    data.set(key, String(value));
  return data;
};

test("every Diary read/write and action rejects guests before SQL", async () => {
  const f = fixture();
  for (const role of [null, "guest"]) {
    f.role(role);
    for (const name of [
      "getDiaryPage",
      "createDiaryEntry",
      "updateDiaryEntry",
      "deleteDiaryEntry",
      "createDiaryMessage",
      "updateDiaryMessage",
      "deleteDiaryMessage",
    ])
      await assert.rejects(
        () => f.dal[name]({}),
        (error) => error === f.denial,
      );
    for (const action of Object.values(f.actions))
      await assert.rejects(
        () => action(form({})),
        (error) => error === f.denial,
      );
  }
  assert.equal(f.calls(), 0);
});

test("entry and message deletion reject missing/stale revisions; SQL binds both ID and revision", async () => {
  const f = fixture(),
    id = randomUUID();
  for (const name of ["deleteDiaryEntry", "deleteDiaryMessage"]) {
    for (const revision of [undefined, 0, -1, 1.5])
      await assert.rejects(() => f.dal[name](id, revision), {
        code: "invalid-input",
      });
    f.handle(async (query, values) => {
      assert.match(query, /WHERE id = .* AND revision = /);
      assert.deepEqual(values, name === "deleteDiaryEntry" ? [id, 2, 1] : [id, 2]);
      return [];
    });
    await assert.rejects(() => f.dal[name](id, 2, 1), { code: "conflict" });
    f.handle(async () => [{ id }]);
    await f.dal[name](id, 3, 1);
  }
});

test("failed create/edit/message actions return only error feedback, without redirect or private draft", async () => {
  const f = fixture(),
    id = randomUUID();
  for (const [operation, databaseError, expected] of [
    ["create-entry", { code: "23505" }, "date-exists"],
    ["update-entry", { code: "23505" }, "date-exists"],
    ["create-message", new Error("offline"), "storage-unavailable"],
    ["update-message", new Error("offline"), "storage-unavailable"],
  ]) {
    f.handle(async () => {
      throw databaseError;
    });
    const result = await f.actions.submitDiaryAction(
      form({
        operation,
        id,
        entryId: id,
        revision: 1,
        diaryDate: "2099-01-17",
        body: "unsaved private draft",
      }),
    );
    assert.deepEqual(result, { error: expected });
  }
  f.handle(async () => []);
  assert.deepEqual(
    await f.actions.submitDiaryAction(
      form({
        operation: "update-entry",
        id,
        revision: 1,
        diaryDate: "2099-01-17",
        body: "draft",
      }),
    ),
    { error: "conflict" },
  );
});

test("deletion requires confirmation; successful actions preserve validated return context", async () => {
  const f = fixture(),
    id = randomUUID();
  const data = form({
    operation: "delete-entry",
    id,
    revision: 2,
    childRevision: 1,
    returnPeriod: "2099-01",
    returnPage: 2,
  });
  assert.deepEqual(await f.actions.submitDiaryAction(data), {
    error: "invalid-input",
  });
  assert.equal(f.calls(), 0);
  f.handle(async () => [{ id }]);
  data.set("confirm_delete", "yes");
  assert.equal(
    (await f.actions.submitDiaryAction(data)).location,
    "/diary?period=2099-01&page=2&status=entry-deleted",
  );
  data.set("returnPeriod", "https://example.invalid");
  data.set("returnPage", "-1");
  assert.equal(
    (await f.actions.submitDiaryAction(data)).location,
    "/diary?status=entry-deleted",
  );
});
