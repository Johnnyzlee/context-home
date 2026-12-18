import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Download,
  Eye,
  LucideSettings2,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  decide,
  newAgent,
  setAgent,
  visible,
  sorted,
  modules,
  type Agent,
  type Area,
  type Text,
} from "./model";
import { windows, type Mode, type Policy, type Field } from "@/lib/agents/policy";
import { Avatar, Identity, Save, Title, useHome, download, Empty, PendingButton, type Popup } from "./ui";

const writes: Record<Mode, Text> = {
  deny: ["Denied", "禁止"],
  review: ["Require approval", "确认后添加"],
  allow: ["Add directly", "直接添加"],
};
const fields: [Field, Text][] = [
  ["time", ["Time", "时间"]],
  ["location", ["Location", "地点"]],
  ["notes", ["Notes", "备注"]],
];
function useGrants(agent: Agent) {
  const { t, label, txt } = useHome();
  const p = agent.policy;
  return [
    ...(p.read === "none"
      ? []
      : [
          p.days === 1
            ? t("Today’s schedule", "今天的日程")
            : t("Schedule · " + p.days + " days", "日程 · " + p.days + " 天"),
        ]),
    ...agent.reads.map(label),
    ...(p.create === "deny" ? [] : [txt(writes[p.create])]),
  ];
}
function Directory() {
  const { state, open, t, go } = useHome();
  const [activity, showActivity] = useState(false);
  return (
    <>
      <Title
        title={t("Agents", "助手")}
        caption={t(
          "Each assistant has its own permissions. Requests run in this browser.",
          "每个助手单独授权。所有请求仅在当前页面模拟。",
        )}
      >
        <PendingButton />
        <button className="button primary" onClick={() => open({ kind: "newAgent" })}>
          <Plus />
          {t("New agent", "新建助手")}
        </button>
      </Title>
      <div className="tabs">
        <button aria-pressed={!activity} onClick={() => showActivity(false)}>
          {t("All agents", "全部助手")}
        </button>
        <button aria-pressed={activity} onClick={() => showActivity(true)}>
          {t("Activity", "访问记录")}
        </button>
      </div>
      {activity ? (
        <Activity />
      ) : (
        <div className="agent-grid">
          {state.agents.map((a) => (
            <AgentCard key={a.id} agent={a} />
          ))}
        </div>
      )}
      <button className="text-btn compare" onClick={() => go("overview")}>
        <ArrowLeft />
        {t("Overview", "总览")}
      </button>
    </>
  );
}
function AgentCard({ agent }: { agent: Agent }) {
  const { t, go } = useHome();
  const grants = useGrants(agent);
  return (
    <article className="agent-card panel">
      <Identity agent={agent} />
      <div className="flex gap wrap">
        {agent.active && grants.length ? (
          grants.map((g) => (
            <span className="badge" key={g}>
              {g}
            </span>
          ))
        ) : (
          <span className="badge">{t("No access", "无权限")}</span>
        )}
      </div>
      <div className="flex gap wrap">
        <button className="button tinted" onClick={() => go("agents/" + agent.id)}>
          <Eye />
          {t("View as", "预览权限")}
        </button>
        <button className="button" onClick={() => go("agents/" + agent.id + "/permissions")}>
          <LucideSettings2 />
          {t("Permissions", "权限")}
        </button>
      </div>
    </article>
  );
}
function Activity({ id }: { id?: string }) {
  const { state, t, txt, findAgent } = useHome();
  const log = state.log.filter((l) => !id || l.agent === id);
  return (
    <>
      <p className="fine">
        {t(
          "Simulated calendar requests, file grants and permission changes in this tab. Previews do not count as assistant activity.",
          "此处显示本页模拟的日程请求、文件分享和权限变更。权限预览不计入访问记录。",
        )}
      </p>
      {!log.length ? (
        <Empty>{t("No activity yet", "暂无记录")}</Empty>
      ) : (
        <div className="panel stack log">
          {log.map((l, i) => (
            <div className="flex line" key={i}>
              <Avatar agent={findAgent(l.agent)} />
              <div>
                <strong>{findAgent(l.agent).name}</strong> · {txt(l.action)}
                <small>{txt(l.subject)}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
function Permissions({ agent }: { agent: Agent }) {
  const { state, t, txt, update, open, go, notify, label } = useHome();
  const [draft, change] = useState(agent);
  const policy = draft.policy;
  const setPolicy = (part: Partial<Policy>) => change({ ...draft, policy: { ...policy, ...part } });
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (JSON.stringify(draft) !== JSON.stringify(agent)) update(setAgent(state, draft));
    notify(["Permissions saved", "权限已保存"]);
    go("agents/" + agent.id);
  }
  return (
    <form className="stack" onSubmit={save}>
      <div className="panel form-panel">
        <div className="between">
          <h2>{t("Schedule", "日程")}</h2>
          <label className="inline">
            <input
              type="checkbox"
              checked={policy.read === "window"}
              onChange={(e) => setPolicy({ read: e.target.checked ? "window" : "none" })}
            />
            {t("Allow reading", "允许读取")}
          </label>
        </div>
        <div className="field-pair">
          <label>
            {t("Date window", "日期范围")}
            <select value={policy.days} onChange={(e) => setPolicy({ days: Number(e.target.value) })}>
              {windows.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? t("Today", "今天") : t("Next " + n + " days", "未来 " + n + " 天")}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Add events", "新增日程")}
            <select value={policy.create} onChange={(e) => setPolicy({ create: e.target.value as Mode })}>
              {(["deny", "review", "allow"] as const).map((m) => (
                <option key={m} value={m}>
                  {txt(writes[m])}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="fine">
          {t(
            "Reading includes every title and date in the window. Choose the additional fields to share. Time and location also apply to new events.",
            "允许读取后，范围内的标题和日期均可见。以下字段可单独授权。时间和地点的设置也适用于新增日程。",
          )}
        </p>
        <div className="flex wrap">
          {fields.map(([key, v]) => (
            <label className="inline" key={key}>
              <input
                type="checkbox"
                checked={policy.fields.includes(key)}
                disabled={policy.read === "none" && (key === "notes" || policy.create === "deny")}
                onChange={(e) =>
                  setPolicy({
                    fields: e.target.checked
                      ? [...policy.fields, key]
                      : policy.fields.filter((f) => f !== key),
                  })
                }
              />
              {txt(v)}
            </label>
          ))}
        </div>
      </div>
      <div className="panel form-panel">
        <h2>{t("Other records", "其他记录")}</h2>
        <p className="fine">
          {t(
            "Allow read access to all records in each selected module. Share files separately in Files.",
            "下列权限覆盖所选模块中的全部记录。文件需要在文件页单独分享。",
          )}
        </p>
        <div className="choice-grid">
          {modules.map((key) => (
            <label key={key} className="inline">
              <input
                type="checkbox"
                checked={draft.reads.includes(key)}
                onChange={(e) =>
                  change({
                    ...draft,
                    reads: e.target.checked ? [...draft.reads, key] : draft.reads.filter((x) => x !== key),
                  })
                }
              />
              {label(key)}
            </label>
          ))}
        </div>
      </div>
      <p className="fine">
        {t(
          "Changing permissions cancels this assistant’s pending proposals and ends its file shares.",
          "修改权限会取消该助手待确认的建议和临时文件授权。",
        )}
      </p>
      <div className="actions">
        <button type="button" className="button" onClick={() => open({ kind: "disabled", agent })}>
          {agent.active ? t("Disable agent", "停用助手") : t("Enable agent", "启用助手")}
        </button>
        <Save>{t("Save permissions", "保存权限")}</Save>
      </div>
    </form>
  );
}
function Preview({ agent, area, highlight }: { agent: Agent; area?: string; highlight?: string }) {
  const { t, txt, state, now, label, go, date, zh, open } = useHome();
  const records = visible(state, agent.id, now);
  const groups: Area[] = [];
  if (agent.active) {
    if (agent.policy.read !== "none") groups.push("schedule");
    groups.push(...agent.reads);
    if (records.some((c) => c.area === "files")) groups.push("files");
  }
  const selected = groups.find((g) => g === area) || groups[0];
  const cards = records.filter((c) => c.area === selected);
  if (selected === "schedule") cards.sort(sorted);
  if (highlight) cards.sort((a, b) => Number(b.id === highlight) - Number(a.id === highlight));
  const p = agent.policy;
  const extras = fields.filter(([f]) => p.fields.includes(f)).map(([, v]) => txt(v));
  return (
    <>
      <div className="panel preview-intro">
        <div className="flex">
          <ShieldCheck />
          <h2>
            {t("View as ", "权限预览 · ")}
            {agent.name}
          </h2>
        </div>
        <p>
          {!agent.active
            ? t("This assistant is disabled.", "此助手已停用。")
            : p.read === "none"
              ? t("No calendar access.", "无法读取日程。")
              : t(
                  "Schedule · " + p.days + " day" + (p.days === 1 ? "" : "s") + " · Title, date",
                  "未来 " + p.days + " 天的日程 · 标题、日期",
                ) + (extras.length ? t(", ", "、") + extras.join(t(", ", "、")) : "")}
        </p>
        {agent.active && (
          <p>
            {t("Add events", "新增日程")} · {txt(writes[p.create])}
          </p>
        )}
        {agent.active && p.create !== "deny" && (
          <button className="button tinted" onClick={() => open({ kind: "write", area: "schedule", agent })}>
            <Plus />
            {t("Add as ", "模拟添加 · ")}
            {agent.name}
          </button>
        )}
      </div>
      {groups.length > 0 && (
        <div className="tabs sub">
          {groups.map((g) => (
            <button aria-pressed={selected === g} key={g} onClick={() => go("agents/" + agent.id + "/" + g)}>
              {label(g)} · {records.filter((c) => c.area === g).length}
            </button>
          ))}
        </div>
      )}
      {!cards.length ? (
        <Empty>{t("No records visible", "没有可见的记录")}</Empty>
      ) : (
        <div className="panel read-list">
          {cards.map((c) => (
            <article className={c.id === highlight ? "line highlight" : "line"} key={c.id}>
              <div>
                <strong>{txt(c.title)}</strong>
                <small>
                  {[date(c.date, "day"), c.time, txt(c.place), txt(c.tag)].filter(Boolean).join(" · ")}
                </small>
                {c.spec && <p>{txt(c.spec)}</p>}
                {c.detail && <p>{txt(c.detail)}</p>}
              </div>
              {c.area === "files" && (
                <button
                  className="button"
                  onClick={() => {
                    if (visible(state, agent.id, Date.now()).some((f) => f.id === c.id)) download(c, zh);
                  }}
                >
                  <Download />
                  {t("Download", "下载")}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
export function AgentPages({ id, tab, highlight }: { id: string; tab: string; highlight?: string }) {
  const { state, t, go } = useHome();
  const agent = state.agents.find((a) => a.id === id);
  if (!agent) return <Directory />;
  const active = tab === "permissions" || tab === "activity" ? tab : "preview";
  return (
    <>
      <a className="text-btn back" href="#agents">
        <ArrowLeft />
        {t("All agents", "全部助手")}
      </a>
      <div className="between wrap">
        <Identity agent={agent} />
        <select
          className="agent-select"
          aria-label={t("Switch assistant", "切换助手")}
          value={agent.id}
          onChange={(e) => go("agents/" + e.target.value)}
        >
          {state.agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {[
          ["preview", t("View as", "预览权限")],
          ["permissions", t("Permissions", "权限")],
          ["activity", t("Activity", "访问记录")],
        ].map(([key, title]) => (
          <button key={key} aria-pressed={key === active} onClick={() => go("agents/" + id + "/" + key)}>
            {title}
          </button>
        ))}
      </div>
      {active === "permissions" ? (
        <Permissions agent={agent} />
      ) : active === "activity" ? (
        <Activity id={id} />
      ) : (
        <Preview agent={agent} area={tab} highlight={highlight} />
      )}
    </>
  );
}

export function AgentDialog({ popup }: { popup: Popup }) {
  const { state, open, update, findAgent, t, txt, notify, go, date } = useHome();
  const [error, setError] = useState("");
  if (popup.kind === "disabled") {
    const a = popup.agent;
    return (
      <>
        <h2 id="dialog-title">
          {a.active ? t("Disable ", "停用 ") : t("Enable ", "启用 ")}
          {a.name}?
        </h2>
        <p>
          {a.active
            ? t(
                "This cancels pending proposals and file shares for this assistant. Existing calendar entries stay in place.",
                "此助手的待确认建议和文件授权将取消。已有日程不受影响。",
              )
            : t("This restores the last saved permissions.", "恢复上次保存的权限。")}
        </p>
        <div className="actions">
          <button className="button" onClick={() => open(null)}>
            {t("Cancel", "取消")}
          </button>
          <button
            className="button primary"
            onClick={() => {
              update(setAgent(state, { ...a, active: !a.active }));
              go("agents/" + a.id);
            }}
          >
            {t("Confirm", "确认")}
          </button>
        </div>
      </>
    );
  }
  if (popup.kind === "newAgent")
    return (
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("name")).trim();
          if (!name || state.agents.some((a) => a.name.toLowerCase() === name.toLowerCase()))
            return setError(t("Choose a unique name.", "请输入不重复的名称。"));
          const a = newAgent(crypto.randomUUID(), name);
          update(setAgent(state, a));
          go("agents/" + a.id + "/permissions");
        }}
      >
        <h2 id="dialog-title">{t("New agent", "新建助手")}</h2>
        <p>
          {t(
            "Start with no access. This creates a local simulation without an API key or external connection.",
            "新助手默认无权限。演示只创建本地模拟身份，不生成密钥，也不连接外部服务。",
          )}
        </p>
        <label>
          {t("Name", "名称")}
          <input required name="name" maxLength={40} placeholder={t("Morning briefing", "晨间简报")} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <Save>{t("Set permissions", "设置权限")}</Save>
        </div>
      </form>
    );
  if (popup.kind === "pending")
    return (
      <>
        <h2 id="dialog-title">{t("For review", "待确认")}</h2>
        {!state.pending.length && <Empty>{t("No pending proposals", "暂无待确认的建议")}</Empty>}
        {state.pending.map(({ event }) => (
          <button className="choice" key={event.id} onClick={() => open({ kind: "review", id: event.id })}>
            <span>
              <strong>{txt(event.title)}</strong>
              <small>
                {findAgent(event.source!).name} · {date(event.date, "day")} {event.time}
              </small>
            </span>
            <ArrowRight />
          </button>
        ))}
      </>
    );
  if (popup.kind !== "review") return null;
  const suggestion = state.pending.find((s) => s.event.id === popup.id);
  if (!suggestion) return null;
  const { event, reason } = suggestion;
  const a = findAgent(event.source!);
  const review = (accepted: boolean) => {
    const next = decide(state, event.id, accepted);
    if (next === state) return;
    update(next);
    open(null);
    if (accepted) {
      go("schedule/" + event.date + "/" + event.id);
    } else notify(["Declined · Schedule unchanged", "已拒绝，日程未变更"]);
  };
  return (
    <>
      <h2 id="dialog-title">{t("Review proposal", "查看建议")}</h2>
      <Identity agent={a} />
      <p>{txt(reason)}</p>
      <div className="tip">
        <strong>{txt(event.title)}</strong>
        <p className="flex">
          <Clock3 />
          {date(event.date, "day")} {event.time} {txt(event.place)}
        </p>
      </div>
      <p className="fine">
        {t(
          "Only the proposed event will be added. Other assistants with access to this date can read its title.",
          "确认后只会添加上述日程。获准读取该日期日程的其他助手也能看到标题。",
        )}
      </p>
      <div className="actions">
        <button className="button" onClick={() => review(false)}>
          <X />
          {t("Decline", "拒绝")}
        </button>
        <button className="button primary" onClick={() => review(true)}>
          <Check />
          {t("Approve change", "确认添加")}
        </button>
      </div>
    </>
  );
}
