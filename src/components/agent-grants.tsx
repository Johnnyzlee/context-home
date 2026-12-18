import "server-only";
import { moduleInfo, moduleLevels, moduleNames } from "@/lib/agents/modules";
import type { Policy } from "@/lib/agents/policy";
import type { Agent } from "@/lib/agents/storage";

const changeLabels = { deny: "denied", review: "with approval", allow: "directly" };

function scheduleGrant({ read, days, create, update }: Policy) {
  if (read === "none" && create === "deny") return null;
  const window = days === 1 ? "Today" : `Next ${days} days`;
  const scope = {
    all: "All dates",
    window,
    own: `Own entries · ${window}`,
    none: "No reads",
  }[read];
  const level =
    create !== update
      ? `Create ${changeLabels[create]} · Update ${changeLabels[update]}`
      : moduleLevels[create === "deny" ? "read" : create];
  return `Schedule · ${level} · ${scope}`;
}

export function AgentGrants({ agent }: { agent: Pick<Agent, "policy" | "module_access"> }) {
  const grants = [
    scheduleGrant(agent.policy),
    ...moduleNames
      .filter((key) => agent.module_access[key] !== "off")
      .map((key) => `${moduleInfo[key].label} · ${moduleLevels[agent.module_access[key]]}`),
  ].filter(Boolean);
  if (!grants.length) return <p>No permissions granted</p>;
  return (
    <ul className="agent-row agent-grants" aria-label="Granted permissions">
      {grants.map((grant) => (
        <li className="agent-grant" key={grant}>
          {grant}
        </li>
      ))}
    </ul>
  );
}
