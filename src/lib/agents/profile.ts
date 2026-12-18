import "server-only";
import { check } from "@/lib/agents/policy";

export const runtimes = {
  "": "Not recorded",
  local: "Local",
  cloud: "Cloud",
  hybrid: "Local and cloud",
  other: "Other",
};

export const profileLimits = { name: 80, access_point: 300, host: 160, connection: 160, setup_notes: 4000 };
export type Profile = Record<keyof typeof profileLimits, string> & { runtime: keyof typeof runtimes };

function text(field: keyof typeof profileLimits, value: unknown) {
  const error = field === "name" ? "name" : "profile";
  check(typeof value === "string", 400, error);
  const normalized = value.replace(/\r\n?/g, "\n");
  const singleLine = field === "setup_notes" ? normalized.replace(/[\n\t]/g, "") : normalized;
  check(normalized.length <= profileLimits[field] && !/\p{Cc}/u.test(singleLine), 400, error);
  // Profiles are plain text. Reject accidental pastes of issued keys and authorization headers.
  check(!/cha_[A-Za-z0-9_-]{43}|Bearer\s+[A-Za-z0-9._~-]{16,}/i.test(normalized), 400, "secret");
  return normalized.trim();
}

export function agentName(value: unknown) {
  const name = text("name", value);
  check(name, 400, "name");
  return name;
}

export function parseProfile(form: FormData): Profile {
  const runtime = form.get("runtime");
  check(typeof runtime === "string" && Object.hasOwn(runtimes, runtime), 400, "profile");
  return {
    name: agentName(form.get("name")),
    runtime: runtime as Profile["runtime"],
    access_point: text("access_point", form.get("access_point")),
    host: text("host", form.get("host")),
    connection: text("connection", form.get("connection")),
    setup_notes: text("setup_notes", form.get("setup_notes")),
  };
}
