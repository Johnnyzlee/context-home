import "server-only";
import { ArrowRight, ArrowUpRight, Bot, CalendarDays, GitBranch, MapPin } from "lucide-react";
import { latestThreadEvent, nextScheduleProposal } from "@/lib/home";

export async function HomeContext() {
  const [thread, proposal] = await Promise.all([
    latestThreadEvent().catch(() => undefined),
    nextScheduleProposal().catch(() => undefined),
  ]);
  if (!thread && !proposal) return null;
  return (
    <section className="home-context" aria-label="Recent work and requests">
      {thread && (
        <article className="home-thread">
          <span className="home-label">
            <GitBranch aria-hidden="true" />
            Latest thread update
          </span>
          <h2>{thread.title}</h2>
          <p>{thread.excerpt}</p>
          <a href={`/threads/${thread.id}?event=${thread.event}`}>
            Open thread <ArrowUpRight aria-hidden="true" />
          </a>
        </article>
      )}
      {proposal && (
        <article className="home-proposal">
          <span className="home-label">
            <Bot aria-hidden="true" />
            {proposal.name}
            <span>Awaiting approval</span>
          </span>
          <h2>{proposal.title}</h2>
          <p>
            <CalendarDays aria-hidden="true" />
            <time dateTime={proposal.date}>
              {new Intl.DateTimeFormat("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              }).format(new Date(proposal.date + "T00:00:00Z"))}
              {proposal.time && " · " + proposal.time}
            </time>
          </p>
          {proposal.location && (
            <p>
              <MapPin aria-hidden="true" />
              {proposal.location}
            </p>
          )}
          <a href={`/agents/${proposal.id}?view=approvals`}>
            Review proposal <ArrowRight aria-hidden="true" />
          </a>
        </article>
      )}
    </section>
  );
}
