import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "context_home_session";
const DAY_SECONDS = 24 * 60 * 60;
const OWNER_MAX_AGE_SECONDS = 400 * DAY_SECONDS;
const FIXED_MAX_AGE_SECONDS = 12 * 60 * 60;

export const SESSION_ROLES = ["owner"] as const;
export type SessionRole = (typeof SESSION_ROLES)[number];

// Existing v2 cookies and the local shortcut keep their original fixed expiry.
const FIXED_VERSION = "v2";
const RENEWABLE_VERSION = "v3";

export function isSessionRole(value: unknown): value is SessionRole {
  return value === "owner";
}

function getRolePassword(role: SessionRole) {
  return role === "owner" ? process.env.OWNER_PASSWORD : undefined;
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function getSigningSecret(role: SessionRole) {
  const password = getRolePassword(role);
  const sessionSecret = process.env.SESSION_SECRET;

  if (
    !password ||
    password.length < 16 ||
    !sessionSecret ||
    sessionSecret.length < 32
  ) {
    return undefined;
  }

  return createHmac("sha256", sessionSecret)
    .update(`${role}:${password}`)
    .digest("base64url");
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function isRoleConfigured(role: SessionRole) {
  return (
    (getRolePassword(role)?.length ?? 0) >= 16 &&
    (process.env.SESSION_SECRET?.length ?? 0) >= 32
  );
}

export function passwordMatches(candidate: string, role: SessionRole) {
  const expected = getRolePassword(role);

  if (!expected || expected.length < 16 || candidate.length > 256) {
    return false;
  }

  const candidateDigest = createHmac("sha256", "password-comparison")
    .update(candidate)
    .digest("base64url");
  const expectedDigest = createHmac("sha256", "password-comparison")
    .update(expected)
    .digest("base64url");

  return safeEqual(candidateDigest, expectedDigest);
}

export function createSessionCookie(login: SessionRole | "local-owner", now = Date.now()) {
  const role = login === "local-owner" ? "owner" : login;
  if (!isSessionRole(role)) throw new Error("Unsupported login.");
  const renewable = login === "owner";
  const version = renewable ? RENEWABLE_VERSION : FIXED_VERSION;
  const maxAge = renewable ? OWNER_MAX_AGE_SECONDS : FIXED_MAX_AGE_SECONDS;
  const secret = getSigningSecret(role);

  if (!secret) {
    throw new Error(`${role} authentication is not configured.`);
  }

  const expiresAt = Math.floor(now / 1000) + maxAge;
  const payload = `${version}.${role}.${expiresAt}`;

  return {
    name: SESSION_COOKIE,
    value: `${payload}.${sign(payload, secret)}`,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge,
    path: "/",
    priority: "high",
  } as const;
}

export function verifySessionToken(
  token: string | undefined,
  now = Date.now(),
) {
  if (!token) {
    return null;
  }

  const [version, roleRaw, expiresAtRaw, providedSignature, ...rest] =
    token.split(".");
  const expiresAt = Number(expiresAtRaw);
  const remaining = expiresAt - Math.floor(now / 1000);
  const renewable = version === RENEWABLE_VERSION && roleRaw === "owner";

  if (
    rest.length > 0 ||
    (version !== FIXED_VERSION && !renewable) ||
    !isSessionRole(roleRaw) ||
    !Number.isSafeInteger(expiresAt) ||
    remaining <= 0 ||
    !providedSignature
  ) {
    return null;
  }

  const secret = getSigningSecret(roleRaw);

  if (!secret) {
    return null;
  }

  const payload = `${version}.${roleRaw}.${expiresAtRaw}`;
  const expectedSignature = sign(payload, secret);

  if (!safeEqual(providedSignature, expectedSignature)) return null;

  return {
    role: roleRaw,
    // Avoid sending a new cookie on every navigation.
    shouldRenew: renewable && remaining <= OWNER_MAX_AGE_SECONDS - DAY_SECONDS,
  };
}
