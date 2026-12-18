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
  await requireSession("owner");
  const { error, notice } = await searchParams;
  const agents = await listAgents().catch(() => null);
  return (
    <div className="page-stack agents agent-directory">
      <PageHeading
        eyebrow="OWNER CONTROLS"
        title="Agents"
        description="Choose what each assistant can see and which changes need your approval."
        actions={
          agents && (
            <div className="agent-row">
              <span className="count-chip">
                <Bot aria-hidden="true" />
                {agents.filter((a) => a.active).length} active
              </span>
              <Link prefetch={false} href="/agents/today" className="agent-button">
                <Activity aria-hidden="true" />
                Today’s activity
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
              New agent
            </summary>
            <div className="agent-panel">
              <p>
                New agents start with no permissions and no key. Review access before connecting an
                assistant.
              </p>
              <form action={saveAgent} className="agent-create">
                <input name="operation" type="hidden" value="new" />
                <label>
                  Agent name
                  <input
                    name="name"
                    placeholder="e.g. Morning assistant"
                    required
                    maxLength={80}
                    autoComplete="off"
                  />
                </label>
                <button className="agent-button primary">Create agent</button>
              </form>
            </div>
          </details>
          {agents.length > 0 && (
            <section className="agent-cards" aria-label="API access">
              {agents.map((agent, i) => {
                const href = "/agents/" + agent.id;
                const subtitle = [agent.runtime && runtimes[agent.runtime], agent.host, agent.connection]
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
                      <p>Optional Schedule fields · {agent.policy.fields.join(", ") || "none"}</p>
                    )}
                    <p className="agent-last">
                      Last request ·{" "}
                      {agent.last_active ? <DateStamp date={agent.last_active} /> : "Never"}
                    </p>
                    <footer>
                      {agent.pending > 0 && (
                        <a className="agent-pending" href={href + "?view=approvals"}>
                          {agent.pending} pending
                        </a>
                      )}
                      <a className="agent-button" href={href + "?view=preview"}>
                        View as
                      </a>
                      <a className="agent-button primary" href={href}>
                        Manage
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
