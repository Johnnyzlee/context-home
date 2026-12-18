import { DurableObject } from "cloudflare:workers";

const keys = [
  "OWNER_PASSWORD",
  "SESSION_SECRET",
  "DATABASE_URL",
  "HOME_DB_ENDPOINT",
  "HOME_DB_NAME",
  "HOME_DB_ROLE",
];

export class ContextHome extends DurableObject {
  async ready() {
    const container = this.ctx.container;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "basic",
        enableInternet: true,
        env: {
          ...Object.fromEntries(keys.map((key) => [key, this.env[key]])),
          CONTEXT_HOME_HOST: "cloudflare-container",
          SITE_ENVIRONMENT: "production",
          HOME_DB_ENV: "production",
        },
      });
    }
    await container.setInactivityTimeout(600_000);
    const port = container.getTcpPort(3000);
    // Probe a public static route. Never retry a user's submission.
    for (let i = 0; i < 100; i++) {
      try {
        const probe = await port.fetch("http://container/robots.txt", {
          signal: AbortSignal.timeout(1000),
        });
        await probe.body?.cancel();
        if (probe.ok) return port;
      } catch {
        // The Node server may still be starting.
      }
      await scheduler.wait(200);
    }
    throw new Error("Startup timed out");
  }

  async fetch(request) {
    if (!this.ctx.container.running) this.startup = null;
    this.startup ??= this.ready().catch((error) => {
      this.startup = null;
      throw error;
    });
    const port = await this.startup;
    const origin = new URL(request.url);
    const upstream = new URL(origin);
    upstream.protocol = "http:";
    upstream.host = "container";
    const forwarded = new Request(upstream, request);
    forwarded.headers.delete("host");
    forwarded.headers.set("x-forwarded-host", origin.host);
    forwarded.headers.set("x-forwarded-proto", "https");
    forwarded.headers.set("x-forwarded-port", "443");
    const result = await port.fetch(forwarded);
    const response = new Response(result.body, result);
    // Next can build redirects from the internal HTTP origin. Rebuild the
    // destination with only the public request origin and a local path.
    const location = result.headers.get("location");
    if (location) {
      const target = new URL(location, origin);
      origin.pathname = target.pathname;
      origin.search = target.search;
      origin.hash = target.hash;
      response.headers.set("location", origin.href);
    }
    if (!origin.pathname.startsWith("/_next/static/"))
      response.headers.set("cache-control", "private, no-store");
    return response;
  }
}

const worker = {
  async fetch(request, env) {
    if (new URL(request.url).protocol !== "https:") return new Response(null, { status: 400 });
    if (!keys.every((key) => typeof env[key] === "string" && env[key].length)) {
      return new Response("Configuration incomplete", { status: 503 });
    }
    // A new deployment or key rotation must not reuse an old container.
    return env.HOME.getByName(env.VERSION.id).fetch(request);
  },
};
export default worker;
