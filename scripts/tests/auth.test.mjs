import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { sourceLoader } from "./load-source.mjs";

// Synthetic credentials only; this suite never loads environment files.
const load = sourceLoader();
const auth = load("src/lib/auth.ts");
const { proxy } = load("src/proxy.ts");
const hour = 60 * 60 * 1000;
const day = 24 * hour;
const now = Date.UTC(2026, 0, 1);
const issue = (role, at = now) => auth.createSessionCookie(role, at).value;
const roleAt = (token, at) => auth.verifySessionToken(token, at)?.role ?? null;

test.beforeEach(() => {
  process.env.OWNER_PASSWORD = randomBytes(24).toString("hex");
  process.env.GUEST_PASSWORD = randomBytes(24).toString("hex");
  process.env.SESSION_SECRET = randomBytes(48).toString("hex");
});

test("only Owner password logins outlive the fixed twelve-hour window", () => {
  for (const login of ["local-owner"]) {
    const cookie = auth.createSessionCookie(login, now);
    assert.equal(cookie.maxAge, (12 * hour) / 1000);
    assert.deepEqual(auth.verifySessionToken(cookie.value, now + 12 * hour - 1), {
      role: "owner",
      shouldRenew: false,
    });
    assert.equal(roleAt(cookie.value, now + 12 * hour), null);
  }
  const owner = auth.createSessionCookie("owner", now);
  assert.equal(owner.maxAge, (400 * day) / 1000);
  assert.equal(roleAt(owner.value, now + 12 * hour), "owner");
  assert.equal(auth.verifySessionToken(owner.value, now + day - 1).shouldRenew, false);
  assert.equal(auth.verifySessionToken(owner.value, now + day).shouldRenew, true);
  assert.equal(roleAt(owner.value, now + 400 * day - 1), "owner");
  assert.equal(roleAt(owner.value, now + 400 * day), null);
});

test("return visits renew only valid, eligible Owner sessions", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: now + 399 * day });
  const request = (token, path = "/settings", method = "GET", headers = {}) =>
    proxy(
      new NextRequest("https://localhost" + path, {
        method,
        headers: { cookie: auth.SESSION_COOKIE + "=" + token, ...headers },
      }),
    );
  const original = issue("owner");
  const renewed = request(original).cookies.get(auth.SESSION_COOKIE);
  assert.ok(renewed?.httpOnly && renewed.sameSite === "strict" && renewed.path === "/");
  assert.equal(renewed.maxAge, (400 * day) / 1000);
  assert.equal(roleAt(renewed.value, now + 401 * day), "owner");
  assert.equal(roleAt(renewed.value, now + 799 * day), null);
  for (const response of [
    request(renewed.value),
    request(original, "/api/logout", "POST"),
    request(original, "/api/workspace-status"),
    request(original, "/settings", "GET", { "next-router-prefetch": "1" }),
    request(original + "invalid"),
    request(issue("owner", now - day)),
    request(original, "/api/v1/schedules"),
    request(issue("local-owner", Date.now())),
  ])
    assert.ok(!response.headers.has("set-cookie"));
  process.env.SESSION_SECRET += "-rotated";
  assert.equal(request(renewed.value).status, 307);
  assert.equal(request(original).status, 307);
});

test("local shortcut requires development, a loopback host and the script flag", async (t) => {
  const { GET } = load("src/app/api/dev-login/route.ts");
  const original = process.env;
  process.env = {
    ...original,
    NODE_ENV: "development",
    DATABASE_URL: "",
    VERCEL: "",
    VERCEL_ENV: "",
    SITE_ENVIRONMENT: "development",
    CONTEXT_HOME_DEMO: "1",
    CONTEXT_HOME_DEMO_DIGEST: "a".repeat(64),
  };
  t.after(() => {
    process.env = original;
  });
  delete process.env.LOCAL_DEV_OWNER_AUTO_LOGIN;
  const invoke = (host = "127.0.0.1:3000") =>
    GET(new Request("http://127.0.0.1:3000/api/dev-login", { headers: { host } }));
  assert.equal((await invoke()).status, 404);
  process.env.LOCAL_DEV_OWNER_AUTO_LOGIN = "enabled";
  assert.equal((await invoke("example.org")).status, 404);
  assert.equal((await invoke("example.org@127.0.0.1")).status, 404);
  const { databaseConnection } = load("src/lib/database-config.ts");
  assert.equal(databaseConnection(), "memory:demo");
  for (const [key, value] of Object.entries({
    CONTEXT_HOME_HOST: "cloudflare-container",
    DATABASE_URL: "postgres://example.invalid",
    VERCEL: "1",
    VERCEL_ENV: "preview",
    SITE_ENVIRONMENT: "production",
    CONTEXT_HOME_DEMO: "",
    CONTEXT_HOME_DEMO_DIGEST: "",
  })) {
    const before = process.env[key];
    process.env[key] = value;
    assert.equal((await invoke()).status, 404);
    assert.equal(databaseConnection(), undefined);
    process.env[key] = before;
  }
  const local = await invoke();
  assert.equal(local.status, 303);
  const cookie = local.cookies.get(auth.SESSION_COOKIE);
  assert.equal(cookie.maxAge, (12 * hour) / 1000);
  assert.deepEqual(auth.verifySessionToken(cookie.value), { role: "owner", shouldRenew: false });
  process.env.NODE_ENV = "production";
  assert.equal((await invoke()).status, 404);
});

test("real session signatures, expiry, tampering and password rotation and retired Guest signatures", () => {
  const owner = issue("owner", now);
  const sign = (input, secret) => createHmac("sha256", secret).update(input).digest("base64url");
  const payload = "v2.guest." + String(now / 1000 + 3600);
  const guest =
    payload + "." + sign(payload, sign("guest:" + process.env.GUEST_PASSWORD, process.env.SESSION_SECRET));
  assert.throws(() => issue("guest", now));
  assert.equal(roleAt(owner, now), "owner");
  assert.equal(roleAt(guest, now), null);
  assert.equal(auth.passwordMatches("incorrect", "owner"), false);
  assert.equal(auth.passwordMatches(process.env.OWNER_PASSWORD, "owner"), true);
  assert.equal(auth.passwordMatches(process.env.OWNER_PASSWORD, "guest"), false);
  for (const token of [
    undefined,
    "",
    owner.replace("owner", "guest"),
    owner.replace("v3.", "v2."),
    issue("local-owner").replace("v2.", "v3."),
    owner + ".extra",
    owner.slice(0, -3),
    "v2.admin.9999999999.fake",
  ])
    assert.equal(roleAt(token, now), null);
  process.env.GUEST_PASSWORD += "-rotated";
  assert.equal(roleAt(guest, now), null);
  assert.equal(roleAt(owner, now), "owner");
  process.env.OWNER_PASSWORD += "-rotated";
  assert.equal(roleAt(owner, now), null);
  const newOwner = issue("owner", now);
  process.env.SESSION_SECRET += "-rotated";
  assert.equal(roleAt(newOwner, now), null);
  delete process.env.SESSION_SECRET;
  assert.equal(auth.isRoleConfigured("owner"), false);
  assert.equal(roleAt(newOwner, now), null);
  assert.throws(() => issue("owner", now));
});

test("Production databases require a matching host and never permit the local demo", (t) => {
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  const { siteEnvironment, isDemo } = load("src/lib/database-config.ts");
  process.env = {
    ...original,
    NODE_ENV: "production",
    SITE_ENVIRONMENT: "production",
    CONTEXT_HOME_HOST: "",
    VERCEL: "",
    VERCEL_ENV: "",
  };
  assert.equal(siteEnvironment(), undefined);
  process.env.CONTEXT_HOME_HOST = "cloudflare-container";
  assert.equal(siteEnvironment(), "production");
  assert.equal(isDemo(), false);
  process.env.VERCEL_ENV = "preview";
  assert.equal(siteEnvironment(), undefined);
  process.env.VERCEL_ENV = "production";
  assert.equal(siteEnvironment(), undefined);
  delete process.env.CONTEXT_HOME_HOST;
  assert.equal(siteEnvironment(), "production");
  process.env.SITE_ENVIRONMENT = "development";
  assert.equal(siteEnvironment(), undefined);
});

test("Language changes are limited to recognized display locales", () => {
  const { translations } = load("src/lib/i18n/messages.ts");
  const cn = translations("zh-CN");
  assert.equal(cn("Schedule"), "日程");
  assert.equal(cn("Files"), "文件");
  assert.equal(cn("constructor"), "constructor");
  assert.equal(translations("unknown")("Schedule"), "Schedule");
  assert.equal(translations("en").locale, "en");
  assert.equal(cn("Schedule"), "日程");
});
