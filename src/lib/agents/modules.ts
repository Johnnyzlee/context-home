import { check } from "@/lib/agents/policy";

export const moduleInfo = {
  radar: {
    label: "Radar",
    scope:
      "Read all items, including undated, expired and archived items. Includes categories, dates, tags, locations, notes and links.",
  },
  career: {
    label: "Career",
    scope:
      "Applications and progress. Activities and industry research are read-only. Excludes resume links and email details.",
  },
  threads: {
    label: "Threads",
    scope: "Thread backgrounds, events and comments. Status history and tags are read-only.",
  },
  diary: {
    label: "Diary",
    scope: "All diary entries and follow-up messages, including their full text.",
  },
  wallet: {
    label: "Wallet",
    scope:
      "Subscriptions, balances, credit, memberships and benefits. Histories and bills are read-only. Excludes account numbers, payment methods and management links.",
  },
  inventory: {
    label: "Inventory",
    scope: "Physical items, including locations, specifications and notes.",
  },
};
export const moduleLevels = {
  off: "No access",
  read: "Read only",
  review: "Write with approval",
  allow: "Write directly",
};
export type Module = keyof typeof moduleInfo;
export type Level = keyof typeof moduleLevels;
export type ModuleAccess = Record<Module, Level>;
export const moduleNames = Object.keys(moduleInfo) as Module[];

const readOnlyLevels = { off: moduleLevels.off, read: moduleLevels.read };

export function levelsFor(name: Module) {
  return name === "radar" ? readOnlyLevels : moduleLevels;
}

export function moduleAccess(input: unknown): ModuleAccess {
  check(input && typeof input === "object" && !Array.isArray(input));
  const values = input as Record<string, unknown>;
  const access = {} as ModuleAccess;
  for (const key of moduleNames) {
    const value = Object.hasOwn(values, key) ? values[key] : "off";
    check(typeof value === "string" && Object.hasOwn(levelsFor(key), value));
    access[key] = value as Level;
  }
  return access;
}

export function canWrite(level: Level) {
  return level === "allow" || level === "review";
}
