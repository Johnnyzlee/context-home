import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import parser from "next/dist/compiled/node-html-parser/index.js";
import { sourceLoader } from "./load-source.mjs";

const load = sourceLoader({
  "@/app/(knowledge)/agents/actions": {},
  "@/lib/database-config": {},
});
const { activityHttp } = load("src/lib/agents/activity-http.ts");
const { Activity } = load("src/components/agent-activity.tsx");
const origin = "https://workspace.example.org";
const base = origin + "/api/v1/";

test("Activity keeps only recognized URL parts and never copies request secrets", () => {
  const info = (url, method = "GET") =>
    activityHttp(
      new Request(url, {
        method,
        headers: {
          "x-forwarded-host": "unsafe-forwarded.example",
          authorization: "Bearer unsafe-credential",
          cookie: "login=unsafe-cookie",
        },
        ...(method === "POST" && { body: "unsafe-body" }),
      }),
      new Response(null, { status: 403 }),
    );
  for (const path of [
    "access",
    "openapi.json",
    "snapshot",
    "schedules?all=true",
    "schedules?page=2&days=7",
    "wallet/bills?page=3",
    "requests/" + randomUUID(),
    "career/activities",
    "threads/comments",
  ]) {
    const data = info(base + path);
    assert.equal(data.url, base + path);
    assert.equal(data.status, 403);
    assert.equal(data.method, "GET");
    assert.equal(data.redacted, false);
    assert.ok(!JSON.stringify(data).includes("unsafe-"));
  }
  const alternate = "https://personal.example.org/api/v1/inventory/" + "1".repeat(64);
  assert.equal(info(alternate, "PATCH").url, alternate);
  for (const [input, expected] of [
    ["schedules?page=4&token=unsafe-token&days=7", "schedules?page=4&days=7"],
    ["schedules?days=7&days=unsafe-duplicate&page=4", "schedules?page=4"],
    ["schedules?all=false&days=9999999&page=01", "schedules"],
    ["schedules?all=true&all=true", "schedules"],
    ["wallet?days=5&all=true&page=12", "wallet?page=12"],
    ["schedules?%75nsafe-name=1&page=unsafe%0Avalue", "schedules"],
    ["requests/unsafe-id", "[path omitted]"],
    ["wallet/unsafe-path?page=3", "[path omitted]"],
    ["unsafe-path%2Faccess?unsafe-query=1", "[path omitted]"],
    ["snapshot?page=4", "snapshot"],
  ]) {
    const data = info(base + input);
    assert.ok(data.redacted);
    assert.equal(data.url, base + expected);
    assert.ok(!JSON.stringify(data).includes("unsafe"));
  }
  const untrusted = info(origin + ".unsafe-host.example/api/v1/diary", "POST");
  assert.ok(untrusted.redacted && !JSON.stringify(untrusted).includes("unsafe"));
  assert.equal(untrusted.url, "[host omitted]/api/v1/diary");
});

function event(seconds, values = {}) {
  const at = new Date(Date.UTC(2026, 0, 1, 17, 0, -seconds));
  return {
    id: randomUUID(),
    occurred_at: at,
    actor: "agent",
    action: "Read schedules",
    result: "allowed",
    item_count: 1,
    http_method: "GET",
    http_status: 200,
    request_url: base + "schedules?days=7&page=2",
    url_redacted: false,
    group_start: at,
    group_end: at,
    group_size: 1,
    group_position: 1,
    group_successes: 1,
    group_failures: 0,
    group_records: 1,
    ...values,
  };
}

function render(activity) {
  const links = new Map([["ref", { kind: "one-off", id: "fixture", title: "Synthetic schedule" }]]);
  const html = renderToStaticMarkup(Activity({ data: { activity, links }, page: 1 }));
  return parser.parse(html);
}

test("Activity preserves Owner and historical events, links, HTTP details and HKT", () => {
  const legacy = { http_method: null, http_status: null, request_url: null, url_redacted: null };
  const stats = {
    group_start: event(3).occurred_at,
    group_end: event(0).occurred_at,
    group_size: 3,
    group_successes: 1,
    group_failures: 1,
    group_records: 10,
  };
  const dom = render([
    event(0, { ...stats, read_refs: ["ref"] }),
    event(1, { ...legacy, actor: "owner", action: "Review schedule", result: "applied", item_count: null }),
    event(2, { ...stats, ...legacy, item_count: 9, group_position: 2 }),
    event(3, {
      ...stats,
      http_status: 403,
      result: "forbidden",
      item_count: null,
      url_redacted: true,
      group_position: 3,
    }),
  ]);
  assert.equal(dom.querySelectorAll("details.activity-group").length, 1);
  const group = dom.querySelector("details.activity-group");
  assert.doesNotMatch(group.text, /Owner/);
  const summary = group.querySelector("summary").text;
  assert.match(summary, /00:59:57.*01:00:00 HKT · 3 requests/);
  assert.match(summary, /1 succeeded.*1 failed.*1 without HTTP status.*10 records returned/);
  assert.match(dom.text, /2 Jan 2026, 01:00:00 HKT/);
  assert.equal(dom.querySelector("code").text, "GET " + base + "schedules?days=7&page=2");
  assert.equal(dom.querySelectorAll("code").length, 2);
  assert.ok(dom.querySelector('a[href="/schedule#schedule-one-off-fixture"]'));
  assert.match(dom.text, /Owner · Review schedule/);
  assert.equal(dom.text.match(/HTTP details were not recorded/g).length, 1);
  assert.match(dom.text, /9 records returned/);
  assert.match(dom.text, /HTTP 403/);
  assert.match(dom.text, /0 records returned/);
  assert.match(dom.text, /omitted for privacy/);
});

test("Activity uses whole-group totals and shows the visible range on each page", () => {
  const stats = {
    group_start: event(30).occurred_at,
    group_end: event(0).occurred_at,
    group_size: 31,
    group_successes: 31,
    group_records: 55,
  };
  const rows = Array.from({ length: 31 }, (_, i) => event(i, { ...stats, group_position: i + 1 }));
  const first = render(rows.slice(0, 26));
  const next = render([...rows.slice(25), event(145)]);
  assert.equal(first.querySelectorAll("article").length, 25);
  assert.equal(next.querySelectorAll("article").length, 7);
  assert.equal(next.querySelectorAll("details.activity-group").length, 2);
  assert.match(first.text, /Showing 1–25 of 31 requests on this page/);
  assert.match(next.text, /Showing 26–31 of 31 requests on this page/);
  for (const dom of [first, next]) {
    assert.match(dom.querySelector("summary").text, /31 requests.*31 succeeded.*55 records returned/);
    assert.doesNotMatch(dom.text, /scheduled patrol|Agent run/i);
  }
  assert.match(first.querySelector("nav a").getAttribute("href"), /page=2/);
});
