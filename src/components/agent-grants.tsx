import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { moduleInfo, moduleLevels, moduleNames } from "@/lib/agents/modules";
import type { Translate } from "@/lib/i18n/messages";
import type { Policy } from "@/lib/agents/policy";
import type { Agent } from "@/lib/agents/storage";

const changeLabels = { deny: "denied", review: "with approval", allow: "directly" };

function scheduleGrant({ read, days, create, update }: Policy, tr: Translate) {
  if (read === "none" && create === "deny") return null;
  const window = days === 1 ? tr("Today") : tr.zh ? `未来 ${days} 天` : `Next ${days} days`;
  const scope = {
    all: tr("All dates"),
    window,
    own: tr.zh ? `仅自己创建 · ${window}` : `Own entries · ${window}`,
    none: tr.zh ? "禁止读取" : tr("No reads"),
  }[read];
  const level =
    create !== update
      ? tr.zh
        ? `${create === "allow" ? "可直接新增" : create === "review" ? "新增需确认" : "禁止新增"} · ${update === "deny" ? "禁止修改" : "修改" + tr(changeLabels[update])}`
        : `Create ${changeLabels[create]} · Update ${changeLabels[update]}`
      : tr(moduleLevels[create === "deny" ? "read" : create]);
  return `${tr("Schedule")} · ${level} · ${scope}`;
}

export function AgentGrants({ agent }: { agent: Pick<Agent, "policy" | "module_access" | "shared_files"> }) {
  const tr = useTranslations();
  const grants = [
    scheduleGrant(agent.policy, tr),
    agent.shared_files ? tr("Shared files") : null,
    ...moduleNames
      .filter((key) => agent.module_access[key] !== "off")
      .map((key) => `${tr(moduleInfo[key].label)} · ${tr(moduleLevels[agent.module_access[key]])}`),
  ].filter(Boolean);
  if (!grants.length) return <p>{tr("No permissions granted")}</p>;
  return (
    <ul className="agent-row agent-grants" aria-label={tr("Granted permissions")}>
      {grants.map((grant) => (
        <li className="agent-grant" key={grant}>
          {grant}
        </li>
      ))}
    </ul>
  );
}
