import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import net from "node:net";

// Process-scoped synthetic credentials. No environment files, real cookies,
// database reads/writes or browser login handoffs are used by this check.
export async function checkContentRoutes(root, records = []) {
  const listener = net.createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));
  const base = `http://127.0.0.1:${port}`;
  const owner = randomBytes(24).toString("hex"),
    guest = randomBytes(24).toString("hex");
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: root,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        TMPDIR: process.env.TMPDIR,
        OWNER_PASSWORD: owner,
        GUEST_PASSWORD: guest,
        SESSION_SECRET: randomBytes(48).toString("hex"),
        DATABASE_URL: "",
        SITE_ENVIRONMENT: "development",
        NODE_ENV: "production",
      },
      stdio: "ignore",
    },
  );
  let exited = false;
  server.on("exit", () => {
    exited = true;
  });
  const request = (route, init = {}) =>
    fetch(base + route, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
  async function signIn(role, password) {
    const r = await request("/api/login", {
      method: "POST",
      body: new URLSearchParams({ role, password }),
      headers: { origin: base },
    });
    assert.equal(r.status, 303);
    const cookie = r.headers.get("set-cookie");
    assert.ok(cookie);
    const maxAge = 400 * 86400;
    assert.ok(cookie.split("; ").includes("Max-Age=" + maxAge), "role-specific cookie lifetime");
    for (const flag of ["HttpOnly", "Secure", "SameSite=strict", "Path=/"])
      assert.ok(cookie.toLowerCase().includes(flag.toLowerCase()), "cookie-attribute");
    return r.headers.get("set-cookie").split(";")[0];
  }
  const decode = (html) =>
    html
      .replaceAll("&amp;", "&")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&#x27;", "'")
      .replaceAll("&#39;", "'");
  try {
    let ready = false;
    for (let n = 0; n < 100 && !exited; n++) {
      try {
        if ((await request("/login")).status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(ready, "local-server-readiness");
    for (const route of [
      "/",
      "/agents",
      "/agents/today",
      "/notes/field-guide",
      "/files",
      "/diary",
      "/threads",
    ]) {
      const anonymous = await request(route);
      assert.equal(anonymous.status, 307);
      assert.doesNotMatch(await anonymous.text(), /listening walk|route cards|field guide|side gate/i);
    }
    let r = await request("/career");
    assert.ok([303, 307].includes(r.status));
    assert.equal(new URL(r.headers.get("location"), base).pathname, "/login");
    for (const route of [
      "/schedule/new",
      "/schedule/owner-check/edit",
      "/radar",
      "/radar/new",
      "/radar/00000000-0000-4000-8000-000000000001/edit",
      "/inventory",
      "/inventory/new",
      "/inventory/00000000-0000-4000-8000-000000000001/edit",
      "/wallet/memberships",
      "/wallet/memberships/new",
      "/wallet/memberships/00000000-0000-4000-8000-000000000001/edit",
      "/career/applications/new",
      "/career/applications/unknown-check/edit",
      "/career/others",
      "/career/ai",
      "/career/others/11111111-1111-4111-8111-111111111111",
      "/career/ai/11111111-1111-4111-8111-111111111111",
      "/career/quant",
      "/career/quant/11111111-1111-4111-8111-111111111111",
    ]) {
      r = await request(route);
      assert.ok([303, 307].includes(r.status));
      assert.equal(new URL(r.headers.get("location"), base).pathname, "/login");
    }
    for (const role of ["owner", "guest"]) {
      const invalid = await request("/api/login", {
        method: "POST",
        body: new URLSearchParams({ role, password: "invalid-test-password" }),
        headers: { origin: base },
      });
      assert.equal(invalid.status, 303);
      assert.ok(!invalid.headers.has("set-cookie"));
    }
    const ownerCookie = await signIn("owner", owner);
    for (const [locale, label] of [
      ["zh-CN", "界面语言"],
      ["en", "Interface language"],
      ["bogus", "Interface language"],
    ]) {
      const response = await request("/settings", {
        headers: {
          cookie: ownerCookie + "; context-home-language=" + locale,
        },
      });
      const html = await response.text();
      assert.equal(response.status, 200);
      assert.ok(
        html.includes('<html lang="' + (locale === "zh-CN" ? "zh-CN" : "en") + '"'),
        "document locale",
      );
      assert.ok(html.includes(label), "translated settings");
    }
    assert.equal((await request("/api/files/cv", { headers: { cookie: ownerCookie } })).status, 404);
    for (const obsolete of [
      "/shared",
      "/shared/notes/private-note-template",
      "/schedule/manage",
      "/career/manage",
      "/career/applications/unknown-check/edit",
    ])
      assert.equal((await request(obsolete, { headers: { cookie: ownerCookie } })).status, 404);
    assert.equal((await request("/api/dev-login")).status, 404);
    const guide = await request("/notes/field-guide", { headers: { cookie: ownerCookie } });
    assert.equal(guide.status, 200);
    assert.match(await guide.text(), /How to run a listening walk/);
    assert.match(guide.headers.get("cache-control"), /no-store/);
    assert.match(guide.headers.get("x-robots-tag"), /noindex/);
    assert.doesNotMatch(guide.headers.get("content-security-policy"), /unsafe-eval/);
    for (const route of [
      "/career",
      "/career/applications/new",
      "/schedule",
      "/career/others",
      "/career/ai",
      "/career/quant",
      "/career/crypto",
      "/wallet",
      "/wallet/accounts",
      "/wallet/cards",
      "/wallet/cards/new",
      "/schedule/new",
      "/schedule/owner-check/edit",
      "/radar",
      "/radar/new",
      "/radar/00000000-0000-4000-8000-000000000001/edit",
      "/inventory",
      "/inventory/new",
      "/inventory/00000000-0000-4000-8000-000000000001/edit",
      "/wallet/memberships",
      "/wallet/memberships/new",
      "/wallet/memberships/00000000-0000-4000-8000-000000000001/edit",
      "/wallet/benefits",
      "/wallet/benefits/new",
      "/wallet/benefits/00000000-0000-4000-8000-000000000001/edit",
      "/threads",
      "/diary",
      "/notes",
      "/files",
      "/agents",
      "/agents/11111111-1111-4111-8111-111111111111?view=activity&page=2",
      "/settings",
    ]) {
      r = await request(route, { headers: { cookie: ownerCookie } });
      assert.equal(r.status, 200);
      const html = decode(
        (await r.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, ""),
      );
      if (route.startsWith("/schedule")) {
        assert.ok(html.includes("Schedule unavailable"), "schedule-outage-state");
        assert.ok(
          !/Add schedule|Save schedule|Save changes|Mark completed/.test(html),
          "offline-schedule-write",
        );
        for (const record of records.filter((v) => v.file.endsWith("/schedule.ts"))) {
          assert.ok(!html.includes(record.title), "offline-schedule-registry-fallback");
        }
      }
      if (route.startsWith("/radar")) {
        assert.ok(html.includes("Radar unavailable"));
        assert.doesNotMatch(html, /Save item|Save changes|Add date|No items here yet/);
      }
      if (route === "/inventory/new") {
        assert.ok(html.includes("Item name") && html.includes("Save and add another"));
      }
      if (route === "/inventory") assert.ok(html.includes("Inventory unavailable"));
      if (route === "/wallet/memberships/new") {
        assert.ok(html.includes("Program name") && html.includes("Save membership"));
      }
      if (route === "/career") {
        for (const record of records.filter((v) => v.file.endsWith("/career.ts"))) {
          assert.ok(html.includes(record.title), "owner-content-rendering");
        }
      }
    }
    r = await request("/", { headers: { cookie: ownerCookie } });
    assert.equal(r.status, 200);
    const retired = await request("/api/login", {
      method: "POST",
      body: new URLSearchParams({ role: "guest", password: guest }),
    });
    assert.equal(retired.status, 303);
    assert.ok(!retired.headers.has("set-cookie"));
    const login = await (await request("/login")).text();
    assert.ok(!login.includes("Guest") && login.includes("Owner password"));
    for (const path of [
      "/api/v1/access",
      "/api/v1/schedules",
      "/api/v1/schedules?all=true",
      "/api/v1/snapshot",
      "/api/v1/openapi.json",
    ]) {
      const denied = await request(path, { headers: { cookie: ownerCookie } });
      assert.equal(denied.status, 401);
      assert.match(denied.headers.get("cache-control"), /no-store/);
      assert.ok(!denied.headers.has("set-cookie"));
      assert.deepEqual(await denied.json(), { error: "unauthorized" });
    }
    const invalidHeaders = {
      cookie: "context_home_session=v2.guest.4102444800.invalid",
      authorization: "Bearer invalid",
    };
    const ownerControls =
      /Radar|Add date|Inventory|Save item|Search items|inventory-categories|Search schedules|Add schedule|schedule-one-off-|schedule-recurring-|schedule-tag-picker|customTags/;
    for (const route of [
      "/career",
      "/career/applications/new",
      "/career/applications/unknown-check/edit",
      "/career/others",
      "/career/ai",
      "/career/others/11111111-1111-4111-8111-111111111111",
      "/career/ai/11111111-1111-4111-8111-111111111111",
      "/career/quant",
      "/career/quant/11111111-1111-4111-8111-111111111111",
      "/schedule",
      "/diary",
      "/threads",
      "/notes",
      "/files",
      "/career/crypto",
      "/wallet",
      "/wallet/accounts",
      "/wallet/cards",
      "/wallet/cards/new",
      "/schedule/new",
      "/schedule/owner-check/edit",
      "/radar",
      "/radar/new",
      "/radar/00000000-0000-4000-8000-000000000001/edit",
      "/inventory",
      "/inventory/new",
      "/inventory/00000000-0000-4000-8000-000000000001/edit",
      "/wallet/memberships",
      "/wallet/memberships/new",
      "/wallet/memberships/00000000-0000-4000-8000-000000000001/edit",
      "/wallet/benefits",
      "/wallet/benefits/new",
      "/wallet/benefits/00000000-0000-4000-8000-000000000001/edit",
      "/agents",
      "/agents/11111111-1111-4111-8111-111111111111?view=activity&page=2",
      "/settings",
    ]) {
      r = await request(route, { headers: invalidHeaders });
      assert.ok([303, 307].includes(r.status));
      assert.equal(new URL(r.headers.get("location"), base).pathname, "/login");
      const html = decode(await r.text());
      assert.ok(!ownerControls.test(html), "guest-owner-controls");
      assert.ok(
        !html.includes("Search memberships") &&
          !html.includes("Save membership") &&
          !html.includes("membership-"),
        "guest-membership-leak",
      );
      assert.ok(
        !html.includes("Quant Research") && !html.includes("All positions") && !html.includes("Add company"),
        "guest-quant-content-leak",
      );
      for (const record of records) assert.ok(!html.includes(record.title), "guest-content-leak");
    }
    assert.equal((await request("/api/workspace-status", { headers: invalidHeaders })).status, 307);
    const logout = await request("/api/logout", {
      method: "POST",
      headers: { cookie: ownerCookie, origin: base },
    });
    assert.equal(logout.status, 303);
    assert.ok(logout.headers.get("set-cookie").includes("Max-Age=0"));
    console.log(
      JSON.stringify({
        stage: "security-route-check",
        status: "passed",
        roles: ["owner"],
        databaseAccess: false,
      }),
    );
  } finally {
    if (!exited) {
      server.kill("SIGTERM");
      await Promise.race([once(server, "exit"), new Promise((r) => setTimeout(r, 5000))]);
      if (!exited) {
        server.kill("SIGKILL");
        await once(server, "exit");
      }
    }
  }
}

const { root } = await import("./tests/load-source.mjs");
await checkContentRoutes(root);
