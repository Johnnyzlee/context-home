import { getTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import {
  AgentNotice,
  AgentStatus,
  Approvals,
  Credentials,
  Permissions,
  Preview,
  Profile,
  StorageWarning,
} from "@/components/agent-ui";
import { Activity } from "@/components/agent-activity";
import { requireSession } from "@/lib/auth-server";
import { getAgent } from "@/lib/agents/owner";
import { AccessError } from "@/lib/agents/policy";
import "../agents.css";

const views = {
  permissions: "Permissions",
  profile: "Profile",
  preview: "View as",
  credentials: "API key",
  approvals: "Approvals",
  activity: "Activity",
};

export default async function AgentPage({ params, searchParams }: PageProps<"/agents/[id]">) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params;
  const query = await searchParams;
  const view =
    typeof query.view === "string" && Object.hasOwn(views, query.view) ? query.view : "permissions";
  const page = typeof query.page === "string" && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1;
  const data = await getAgent(
    id,
    view,
    page,
    typeof query.resource === "string" ? query.resource : undefined,
  ).catch((error) => {
    if (error instanceof AccessError && error.status === 404) notFound();
    return null;
  });
  if (!data) return <StorageWarning />;
  const { agent } = data;
  return (
    <div className="page-stack agents">
      <Link prefetch={false} className="agent-back" href="/agents">
        {tr("← All agents")}
      </Link>
      <PageHeading
        eyebrow={tr("AGENT ACCESS")}
        title={agent.name}
        description={tr("Personal Workspace · API access")}
        actions={<AgentStatus agent={agent} />}
      />
      <nav className="agent-tabs" aria-label={tr("Agent settings")}>
        {Object.entries(views).map(([key, label]) => (
          <Link
            prefetch={false}
            key={key}
            href={"?view=" + key}
            aria-current={key === view ? "page" : undefined}
          >
            {tr(label)}
            {key === "approvals" && agent.pending > 0 ? " (" + agent.pending + ")" : ""}
          </Link>
        ))}
      </nav>
      <AgentNotice error={query.error} notice={query.notice} />
      {view === "profile" && data.profile && <Profile agent={agent} profile={data.profile} />}
      {view === "permissions" && <Permissions agent={agent} />}
      {view === "credentials" && <Credentials agent={agent} />}
      {view === "preview" && <Preview data={data} page={page} />}
      {view === "approvals" && <Approvals data={data} />}
      {view === "activity" && <Activity data={data} page={page} />}
    </div>
  );
}
