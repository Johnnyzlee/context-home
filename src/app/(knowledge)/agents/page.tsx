import { getTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { Bot, Plus, Activity } from "lucide-react";
import { AgentGrants } from "@/components/agent-grants";
import { PageHeading } from "@/components/knowledge-ui";
import { AgentNotice, AgentStatus, DateStamp, StorageWarning } from "@/components/agent-ui";
import { listAgents } from "@/lib/agents/owner";
import { requireSession } from "@/lib/auth-server";
import { runtimes } from "@/lib/agents/profile";
import { saveAgent } from "./actions";
import "./agents.css";

export default async function AgentsPage({ searchParams }: PageProps<"/agents">) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { error, notice } = await searchParams;
  const agents = await listAgents().catch(() => null);
  return (
    <div className="page-stack agents agent-directory">
      <PageHeading
        eyebrow={tr("OWNER CONTROLS")}
        title={tr("Agents")}
        description={tr("Choose what each assistant can see and which changes need your approval.")}
        actions={
          agents && (
            <div className="agent-row">
              <span className="count-chip">
                <Bot aria-hidden="true" />
                {agents.filter((a) => a.active).length} {tr("active")}
              </span>
              <Link prefetch={false} href="/agents/today" className="agent-button">
                <Activity aria-hidden="true" />
                {tr("Today’s activity")}
              </Link>
            </div>
          )
        }
      />
      {!agents ? (
        <StorageWarning />
      ) : (
        <>
          <AgentNotice error={error} notice={notice} />
          <details className="knowledge-card new-agent" open={!agents.length || !!error}>
            <summary>
              <Plus aria-hidden="true" />
              {tr("New agent")}
            </summary>
            <div className="agent-panel">
              <p>
                {tr(
                  "New agents start with no permissions and no key. Review access before connecting an assistant.",
                )}
              </p>
              <form action={saveAgent} className="agent-create">
                <input name="operation" type="hidden" value="new" />
                <label>
                  {tr("Agent name")}
                  <input
                    name="name"
                    placeholder={tr("e.g. Morning assistant")}
                    required
                    maxLength={80}
                    autoComplete="off"
                  />
                </label>
                <button className="agent-button primary">{tr("Create agent")}</button>
              </form>
            </div>
          </details>
          {agents.length > 0 && (
            <section className="agent-cards" aria-label={tr("API access")}>
              {agents.map((agent, i) => {
                const href = "/agents/" + agent.id;
                const subtitle = [agent.runtime && tr(runtimes[agent.runtime]), agent.host, agent.connection]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <article key={agent.id} className="knowledge-card agent-card">
                    <header>
                      <span className={"agent-symbol tone-" + (i % 4)} aria-hidden="true">
                        {Array.from(agent.name)[0].toUpperCase()}
                      </span>
                      <div>
                        <h3>
                          <a href={href}>{agent.name}</a>
                        </h3>
                        {subtitle && <p>{subtitle}</p>}
                      </div>
                      <AgentStatus agent={agent} />
                    </header>
                    <AgentGrants agent={agent} />
                    {agent.policy.read !== "none" && (
                      <p>
                        {tr("Optional Schedule fields ·")}{" "}
                        {agent.policy.fields.map(tr).join(tr.zh ? "、" : ", ") || tr("none")}
                      </p>
                    )}
                    <p className="agent-last">
                      {tr("Last request ·")}{" "}
                      {agent.last_active ? <DateStamp date={agent.last_active} /> : tr("Never")}
                    </p>
                    <footer>
                      {agent.pending > 0 && (
                        <a className="agent-pending" href={href + "?view=approvals"}>
                          {agent.pending} {tr("pending")}
                        </a>
                      )}
                      <a className="agent-button" href={href + "?view=preview"}>
                        {tr("View as")}
                      </a>
                      <a className="agent-button primary" href={href}>
                        {tr("Manage")}
                      </a>
                    </footer>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
