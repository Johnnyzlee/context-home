import assert from "node:assert/strict";

// Uses the same disposable sessions as the rest of the Agent API checks.
export async function checkActivity({ db, fresh, change, call, getAgent, modules }) {
  const headers = { cookie: "fixture=unsafe-cookie" };
  const history = async (id, page = 1) => (await getAgent(id, "activity", page)).activity;
  const first = await fresh("Activity A");
  const second = await fresh("Activity B");
  await change(
    "save",
    {
      read: "all",
      create: "deny",
      update: "deny",
      targets: "own",
      days: 7,
      fields: [],
    },
    second,
  );
  assert.equal((await call("schedules?days=7&page=2", { headers })).status, 200);
  assert.equal((await call("schedules?days=8", { headers })).status, 403);
  assert.equal((await call("schedules?page=1&unsafe-name=unsafe-value", { headers })).status, 400);
  assert.equal((await call("unsafe-path?token=unsafe-query", { headers })).status, 404);
  assert.equal((await call("schedules", { method: "HEAD", headers })).status, 200);
  assert.equal((await call("snapshot", { method: "DELETE", headers })).status, 405);
  const events = await history(second);
  const calls = events.filter((row) => row.actor === "agent");
  assert.deepEqual(
    calls.map((r) => r.http_status),
    [405, 200, 404, 400, 403, 200],
  );
  const head = calls[1];
  assert.ok(head.http_method === "HEAD" && head.item_count === 0 && !head.read_refs.length);
  assert.ok(calls[2].url_redacted && calls[3].url_redacted && !calls[4].url_redacted);
  assert.ok(calls[3].request_url.endsWith("/schedules?page=1"));
  assert.ok(calls[4].request_url.endsWith("/schedules?days=8"));
  assert.ok(calls[5].request_url.endsWith("/schedules?days=7&page=2"));
  assert.equal(calls[5].item_count, calls[5].read_refs.length);
  assert.ok(!JSON.stringify(events).includes("unsafe-"));

  // A dispatch error after a database change must roll the change back,
  // retain the public 503 result if possible, and never log the exception.
  const failed = modules({
    async query(sql, params) {
      if (sql.includes("FROM schedule_import")) {
        await db.query("UPDATE workspace_agents SET name='unsafe-mutated' WHERE id=$1", [second]);
        throw new Error("unsafe-internal-detail");
      }
      return db.query(sql, params);
    },
  })("src/lib/agents/api.ts").agentRequest;
  const failure = await call("schedules", { handler: failed, headers });
  assert.deepEqual(failure, { status: 503, body: { error: "unavailable" } });
  const after = await getAgent(second, "activity", 1);
  assert.equal(after.agent.name, "Fixture Activity B");
  assert.equal(after.activity[0].http_status, 503);
  assert.ok(!JSON.stringify(after).includes("unsafe-"));

  // Sixty calls a minute apart form one chain across three pages. Two
  // Owner events and another agent must neither bridge a gap nor split a group.
  await db.query(
    `INSERT INTO agent_activity
      (agent_id,actor,action,result,http_method,http_status,request_url,url_redacted,item_count,occurred_at)
    SELECT $1,'agent','Read schedules',CASE WHEN n=2 THEN 'forbidden' ELSE 'allowed' END,
      'GET',CASE WHEN n=2 THEN 403 ELSE 200 END,'http://localhost/api/v1/schedules',false,
      CASE WHEN n=2 THEN NULL ELSE 2 END,'2098-01-01 00:00Z'::timestamptz+n*interval '60 seconds'
    FROM generate_series(0,59)n`,
    [first],
  );
  await db.query(
    `INSERT INTO agent_activity(agent_id,actor,action,result,occurred_at) VALUES
      ($1,'agent','Earlier call','allowed','2097-12-31 23:58:59.999Z'),
      ($1,'owner','Review','applied','2097-12-31 23:59:30Z'),
      ($1,'owner','Review','applied','2098-01-01 00:01:30Z'),
      ($2,'agent','Other agent','allowed','2097-12-31 23:59:30Z')`,
    [first, second],
  );
  const page1 = await history(first);
  const page2 = await history(first, 2);
  const page3 = await history(first, 3);
  assert.equal(page1.length, 26);
  assert.equal(page1[25].id, page2[0].id);
  assert.equal(page2[25].id, page3[0].id);
  const all = [...page1.slice(0, 25), ...page2.slice(0, 25), ...page3].filter(
    (r) => r.occurred_at.getUTCFullYear() >= 2097,
  );
  assert.equal(all.length, 63);
  assert.equal(new Set(all.map((row) => row.id)).size, 63);
  assert.ok(all.every((row) => row.agent_id === first));
  const chain = all.filter((r) => r.http_status !== null);
  assert.equal(chain.length, 60);
  assert.ok(
    chain.every(
      (r, i) =>
        r.group_size === 60 &&
        r.group_position === i + 1 &&
        r.group_successes === 59 &&
        r.group_failures === 1 &&
        r.group_records === 118 &&
        r.group_start.toISOString() === "2098-01-01T00:00:00.000Z" &&
        r.group_end.toISOString() === "2098-01-01T00:59:00.000Z",
    ),
  );
  const earlier = all.at(-1);
  assert.equal(earlier.action, "Earlier call");
  assert.equal(earlier.group_size, 1);
  assert.equal(earlier.group_successes, 0);
  assert.equal(earlier.group_records, null);
  assert.equal((await history(second))[0].group_size, 1);

  const limited = await fresh("Activity limit");
  await db.query(
    `INSERT INTO agent_activity(agent_id,actor,action,result)
    SELECT $1,'agent','Check access','allowed' FROM generate_series(1,60)`,
    [limited],
  );
  assert.equal((await call("access", { headers })).status, 429);
  assert.equal((await history(limited))[0].http_status, 429);
  await db.query(
    `INSERT INTO agent_activity(agent_id,actor,action,result)
    SELECT $1,'agent','API request','rate_limited' FROM generate_series(1,59)`,
    [limited],
  );
  assert.equal((await call("access", { headers })).status, 429);
  const {
    rows: [limit],
  } = await db.query(
    "SELECT count(*)::int AS total FROM agent_activity WHERE agent_id=$1 AND result='rate_limited'",
    [limited],
  );
  assert.equal(limit.total, 60);
  await db.query(
    "UPDATE agent_activity SET occurred_at=now()-interval '2 minutes' WHERE agent_id=$1 AND result='allowed'",
    [limited],
  );
  assert.equal((await call("access", { headers })).status, 200);
}
