export function isDemo() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.CONTEXT_HOME_DEMO === "1" &&
    process.env.LOCAL_DEV_OWNER_AUTO_LOGIN === "enabled" &&
    process.env.SITE_ENVIRONMENT === "development" &&
    !process.env.DATABASE_URL &&
    !process.env.CONTEXT_HOME_HOST &&
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV &&
    /^[a-f0-9]{64}$/.test(process.env.CONTEXT_HOME_DEMO_DIGEST ?? "")
  );
}

export function siteEnvironment() {
  const value = process.env.SITE_ENVIRONMENT;
  if (value !== "production" && value !== "preview" && value !== "development") return undefined;
  if (process.env.VERCEL_ENV === "production" && value !== "production") return undefined;
  if (process.env.VERCEL_ENV === "preview" && value !== "preview") return undefined;
  if (process.env.CONTEXT_HOME_HOST === "cloudflare-container") {
    if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV !== "production")
      return undefined;
    return value === "production" ? value : undefined;
  }
  if (value === "production" && process.env.VERCEL_ENV !== "production") return undefined;
  return value;
}

export function databaseConnection() {
  if (process.env.CONTEXT_HOME_DEMO) return isDemo() ? "memory:demo" : undefined;
  const environment = siteEnvironment();
  const value = process.env.DATABASE_URL?.trim();
  if (!environment || !value) return undefined;
  try {
    const url = new URL(value);
    const expected = {
      endpoint: process.env.HOME_DB_ENDPOINT,
      database: process.env.HOME_DB_NAME,
      runtimeRole: process.env.HOME_DB_ROLE,
    };
    if (
      process.env.HOME_DB_ENV !== environment ||
      !url.password ||
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname.endsWith(".neon.tech") ||
      url.hostname.split(".")[0].replace(/-pooler$/, "") !== expected.endpoint ||
      decodeURIComponent(url.pathname.slice(1)) !== expected.database ||
      decodeURIComponent(url.username) !== expected.runtimeRole
    )
      return undefined;
    return value;
  } catch {
    return undefined;
  }
}

export function isPreviewEnvironment() {
  return siteEnvironment() === "preview";
}
