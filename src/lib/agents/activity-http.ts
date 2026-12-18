import "server-only";
import { resources } from "@/lib/agents/collections";
import { positiveParam, validId } from "@/lib/agents/policy";
import type { ActivityHttp } from "@/lib/agents/storage";

const origins = new Set(["https://workspace.example.org", "https://personal.example.org"]);
const collections = new Set(["schedules", ...resources().map(([name]) => name)]);
const fixedPaths = new Set(["files", "access", "openapi.json", "snapshot", ...collections]);

function knownPath(path: string, method: string) {
  if (fixedPaths.has(path)) return true;
  const split = path.lastIndexOf("/");
  const base = path.slice(0, split);
  const id = path.slice(split + 1);
  if (base === "requests" || base === "files") return validId(id);
  return method === "PATCH" && collections.has(base) && /^[a-f0-9]{64}$/.test(id);
}

function safeParam(path: string, key: string, value: string) {
  if (key === "page") return collections.has(path) && positiveParam(value);
  if (key === "all") return (path === "schedules" || path === "radar") && value === "true";
  return path === "schedules" && key === "days" && positiveParam(value);
}

// Build from recognized pieces only. This runs even on rejected requests, where
// the hostname, path, parameter names and values can themselves contain secrets.
export function activityHttp(request: Request, response: Response): ActivityHttp {
  const url = new URL(request.url);
  const local =
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    (url.protocol === "http:" || url.protocol === "https:");
  const origin = origins.has(url.origin) || local ? url.origin : "[host omitted]";
  const prefix = "/api/v1/";
  const path = url.pathname.slice(prefix.length);
  const known = url.pathname.startsWith(prefix) && knownPath(path, request.method);
  const params = new URLSearchParams();
  // Only a single validated value per supported key may pass through.
  const checked = new Set<string>();
  for (const [key, value] of url.searchParams) {
    if (!known || checked.has(key) || !safeParam(path, key, value)) continue;
    checked.add(key);
    if (url.searchParams.getAll(key).length === 1) params.set(key, value);
  }
  const query = params.size ? "?" + params.toString() : "";
  const safeUrl = origin + prefix + (known ? path : "[path omitted]") + query;
  return {
    method: request.method,
    status: response.status,
    url: safeUrl,
    redacted: !known || origin !== url.origin || params.size !== url.searchParams.size,
  };
}
