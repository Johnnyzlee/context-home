import "server-only";
import { getTranslations } from "@/lib/i18n/server";
import { ArrowRight, ArrowUpRight, Bot, CalendarDays, GitBranch, MapPin } from "lucide-react";
import { latestThreadEvent, nextScheduleProposal } from "@/lib/home";

export async function HomeContext() {
  const tr = await getTranslations();
  const [thread, proposal] = await Promise.all([
    latestThreadEvent().catch(() => undefined),
    nextScheduleProposal().catch(() => undefined),
  ]);
  if (!thread && !proposal) return null;
  return (
    <section className="home-context" aria-label={tr("Recent work and requests")}>
      {thread && (
        <article className="home-thread">
          <span className="home-label">
            <GitBranch aria-hidden="true" />
            {tr("Latest thread update")}
          </span>
          <h2>{thread.title}</h2>
          <p>{thread.excerpt}</p>
          <a href={`/threads/${thread.id}?event=${thread.event}`}>
            {tr("Open thread")} <ArrowUpRight aria-hidden="true" />
          </a>
        </article>
      )}
      {proposal && (
        <article className="home-proposal">
          <span className="home-label">
            <Bot aria-hidden="true" />
            {proposal.name}
            <span>{tr("Awaiting approval")}</span>
          </span>
          <h2>{proposal.title}</h2>
          <p>
            <CalendarDays aria-hidden="true" />
            <time dateTime={proposal.date}>
              {new Intl.DateTimeFormat(tr.locale, {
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
            {tr("Review proposal")} <ArrowRight aria-hidden="true" />
          </a>
        </article>
      )}
    </section>
  );
}
