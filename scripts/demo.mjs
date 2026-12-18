import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { runExamples } from "./demo-agents.mjs";

if (process.env.VERCEL || process.env.VERCEL_ENV) {
  console.error("The demo runs only on a local development machine.");
  process.exit(1);
}
const host = "127.0.0.1";
const listener = createServer();
listener.listen(0, host);
await once(listener, "listening");
const language = process.argv.includes("--zh") ? "zh-CN" : "en";
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const base = `http://${host}:${port}`;
const key = () => "cha_" + randomBytes(32).toString("base64url");
const keys = { muse: key(), hermes: key(), dou: key(), grok: key() };
const digest = (value) => createHash("sha256").update(value).digest("hex");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "--hostname", host, "--port", String(port)],
  {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      SystemRoot: process.env.SystemRoot,
      NEXT_TELEMETRY_DISABLED: "1",
      NODE_ENV: "development",
      SITE_ENVIRONMENT: "development",
      CONTEXT_HOME_HOST: "",
      CONTEXT_HOME_DEMO: "1",
      CONTEXT_HOME_DEMO_LANGUAGE: language,
      CONTEXT_HOME_DEMO_DIGEST: digest(keys.muse),
      CONTEXT_HOME_DEMO_HERMES: digest(keys.hermes),
      CONTEXT_HOME_DEMO_DOU: digest(keys.dou),
      CONTEXT_HOME_DEMO_GROK: digest(keys.grok),
      LOCAL_DEV_OWNER_AUTO_LOGIN: "enabled",
      OWNER_PASSWORD: randomBytes(32).toString("hex"),
      SESSION_SECRET: randomBytes(48).toString("hex"),
      DATABASE_URL: "",
    },
    stdio: "inherit",
  },
);

let stopping = false;
function stop() {
  stopping = true;
  server.kill("SIGTERM");
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
server.once("exit", (code) => {
  if (!stopping) process.exitCode = code || 1;
});

console.log("Preparing a fictional workspace and four demo agents…");
try {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (stopping || server.exitCode !== null || server.signalCode) throw new Error("Server stopped");
    const ready = await fetch(base + "/robots.txt", {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (ready?.ok) break;
    await wait(250);
    if (attempt === 119) throw new Error("Server did not start");
  }
  await runExamples(port, keys, language);
  console.log(
    `\n  Open Context Home → ${base}/api/dev-login?lang=${language}\n  Try proposals from Muse, 小豆 and Grok Bot or find the plans Hermes added. Press Ctrl+C to discard the demo.\n`,
  );
} catch (error) {
  if (!stopping) {
    console.error("Could not prepare the local demo.", error.message);
    process.exitCode = 1;
    stop();
  }
}
