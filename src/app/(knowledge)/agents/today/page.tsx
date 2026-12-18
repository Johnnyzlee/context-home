import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { requireSession } from "@/lib/auth-server";
import { todaysActivity } from "@/lib/agents/daily";
import { PageHeading } from "@/components/knowledge-ui";
import { StorageWarning } from "@/components/agent-ui";
import "../agents.css";

export default async function TodayPage() {
  await requireSession("owner");
  const report = await todaysActivity().catch(() => null);
  if (!report) return <StorageWarning />;
  const { date, agents } = report;
  return (
    <div className="page-stack agents agent-directory">
      <Link prefetch={false} className="agent-back" href="/agents">
        ← All agents
      </Link>
      <PageHeading
        eyebrow="TODAY’S ACTIVITY"
        title="What did my agents receive?"
        description="Records returned through Context Home since midnight. Repeated reads count each time."
        actions={
          <span className="count-chip">
            <CalendarDays aria-hidden="true" />
            {date} · HKT
          </span>
        }
      />
      <section className="knowledge-card daily-report" aria-label="Recorded API activity">
        {!agents.length && <p>No agent calls recorded today.</p>}
        {agents.map(({ id, name, calls, removed, proposed, returned }, i) => (
          <article key={id}>
            <span className={"agent-symbol tone-" + (i % 4)} aria-hidden="true">
              {Array.from(name)[0].toUpperCase()}
            </span>
            <div className="daily-name">
              <h2>{name}</h2>
              <p>
                {calls} {calls === 1 ? "call" : "calls"} · {proposed}{" "}
                {proposed === 1 ? "proposal" : "proposals"}
              </p>
            </div>
            {returned.size ? (
              <ul aria-label="Records returned">
                {Array.from(returned, ([label, count]) => (
                  <li key={label}>
                    {label} <b>{count}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No records returned</p>
            )}
            {!removed && (
              <Link prefetch={false} href={`/agents/${id}?view=activity`}>
                Activity <ArrowUpRight aria-hidden="true" />
              </Link>
            )}
          </article>
        ))}
      </section>
      <p className="daily-footnote">
        Activity shows what this site sent. It can’t tell you what an assistant retained or accessed in
        other apps.
      </p>
    </div>
  );
}
