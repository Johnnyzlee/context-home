import "server-only";
import { ChevronRight } from "lucide-react";
import { ApplicationText } from "@/components/application-text";
import { PlanningText } from "@/components/planning-text";
import type { getApplicationCards } from "@/lib/career-progress";
import { newestUpdatesFirst } from "@/lib/career-timeline";

type Cards = Awaited<ReturnType<typeof getApplicationCards>>["cards"];

function CardList({ cards }: { cards: Cards }) {
  return (
    <div className="career-record-list">
      {cards.map(({ opportunity, progress }) => (
        <article className="career-record" key={opportunity.id} id={`career-opportunity-${opportunity.id}`}>
          <h3 className="career-opportunity-title">
            <PlanningText fallback={opportunity.language}>{opportunity.organization}</PlanningText> ·{" "}
            <PlanningText fallback={opportunity.language}>{opportunity.role}</PlanningText>
          </h3>
          <p className="career-opportunity-track">
            <PlanningText fallback={opportunity.language}>{opportunity.track}</PlanningText>
          </p>
          {opportunity.location && (
            <p className="career-opportunity-location">
              Location: <PlanningText fallback={opportunity.language}>{opportunity.location}</PlanningText>
            </p>
          )}
          {progress?.currentStatus ? (
            <p>
              Current Status:{" "}
              <PlanningText fallback={opportunity.language}>{progress?.currentStatus}</PlanningText>
            </p>
          ) : null}
          {progress?.nextStep && (
            <p>
              Next step: <PlanningText fallback={opportunity.language}>{progress.nextStep}</PlanningText>
            </p>
          )}
          {progress?.notes && (
            <div className="career-application-notes">
              <strong>Application notes</strong>
              <p>
                <ApplicationText fallback={opportunity.language}>{progress.notes}</ApplicationText>
              </p>
            </div>
          )}
          {progress && progress.history.length > 0 ? (
            <details className="career-application-history">
              <summary>
                <ChevronRight aria-hidden="true" />
                Timeline
              </summary>
              <ol>
                {newestUpdatesFirst(progress.history).map((entry, index) => (
                  <li key={`${entry.date}-${index}`}>
                    <time dateTime={entry.date}>{entry.date}</time>
                    <p>
                      <ApplicationText fallback={opportunity.language}>{entry.description}</ApplicationText>
                    </p>
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
          {opportunity.tags.length > 0 ? (
            <ul className="career-record-tags" aria-label="Opportunity tags">
              {opportunity.tags.map((tag) => (
                <li key={tag}>
                  <PlanningText fallback={opportunity.language}>{tag}</PlanningText>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="quant-actions">
            <a className="text-link" href={`/career/applications/${opportunity.id}/edit`}>
              Edit
            </a>
          </div>
        </article>
      ))}
    </div>
  );
}

export function PipelineCards({ cards }: { cards: Cards }) {
  if (!cards.length) return <p>No applications are being tracked yet.</p>;
  const active = cards.filter((card) => !card.passed);
  const passed = cards.filter((card) => card.passed);
  return (
    <div className="career-activity-groups">
      <section aria-labelledby="active-pipeline-heading">
        <div className="career-activity-group-heading">
          <h3 id="active-pipeline-heading">Active</h3>
          <span>{active.length}</span>
        </div>
        {active.length ? <CardList cards={active} /> : <p>No active applications.</p>}
      </section>
      {passed.length > 0 && (
        <details className="career-activity-history" id="career-passed">
          <summary>
            <span>Passed</span>
            <span>{passed.length}</span>
          </summary>
          <CardList cards={passed} />
        </details>
      )}
    </div>
  );
}
