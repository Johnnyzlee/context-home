import { getTranslations } from "@/lib/i18n/server";
import { PipelineCards } from "@/components/pipeline-cards";
import { PlanningText } from "@/components/planning-text";
import { getApplicationCards } from "@/lib/career-progress";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  BrainCircuit,
  CalendarClock,
  ChartNoAxesCombined,
  Network,
  Search,
} from "lucide-react";

import { CareerActivityCard } from "@/components/career-activity";
import { PageHeading, SectionHeading } from "@/components/knowledge-ui";
import {
  careerActivities,
  careerDocuments,
  getPastCareerActivities,
  getUpcomingCareerActivities,
} from "@/content/career";
import { AI_ROOT, AI_TITLE } from "@/lib/ai-format";
import { OTHERS_ROOT, OTHERS_TITLE } from "@/lib/others-format";
import { LayoutGrid } from "lucide-react";
import "@/components/career-industries.css";
import { requireSession } from "@/lib/auth-server";

export default async function CareerPage() {
  const tr = await getTranslations();
  await requireSession("owner");
  const { cards, available } = await getApplicationCards();
  const now = new Date();
  const upcomingActivities = getUpcomingCareerActivities(now, careerActivities);
  const pastActivities = getPastCareerActivities(now, careerActivities);

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={tr("CAREER PLANNING")}
        title={tr("Career")}
        description={tr("Track opportunities, interviews and the next step for each role.")}
        actions={
          <span className="count-chip">
            <BriefcaseBusiness aria-hidden="true" />
            {tr("Owner view")}
          </span>
        }
      />

      <nav className="career-industry-links" aria-label={tr("Career industries")}>
        <Link className="quant-career-entry" href="/career/quant">
          <span className="career-card-icon" aria-hidden="true">
            <ChartNoAxesCombined />
          </span>
          <span>{tr("Quant Research")}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href="/career/crypto">
          <span className="career-card-icon" aria-hidden="true">
            <Network />
          </span>
          <span>{tr("Crypto")}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href={AI_ROOT}>
          <span className="career-card-icon" aria-hidden="true">
            <BrainCircuit />
          </span>
          <span>{tr(AI_TITLE)}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href={OTHERS_ROOT}>
          <span className="career-card-icon" aria-hidden="true">
            <LayoutGrid />
          </span>
          <span>{tr(OTHERS_TITLE)}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
      </nav>

      {careerDocuments.length > 0 && (
        <div className="career-document-cards">
          <section className="knowledge-card career-document-card" aria-label={tr("Resume")}>
            <SectionHeading title={tr("Resume")} description={tr("Saved document links.")} />
            <ul className="career-resume-list">
              {careerDocuments.map((document) => (
                <li key={document.id} id={`career-document-${document.id}`}>
                  <a className="text-link" href={document.href} target="_blank" rel="noopener noreferrer">
                    <PlanningText>{document.title}</PlanningText> <ArrowUpRight aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      <section className="career-columns" aria-label={tr("Career tracking")}>
        <article className="knowledge-card career-tracker-card">
          <span className="career-card-icon" aria-hidden="true">
            <Search />
          </span>
          <div className="career-pipeline-content">
            <header className="career-pipeline-heading" id="career-pipeline">
              <div>
                <div className="card-kicker">{tr("PIPELINE")}</div>
                <h2>{tr("Applications & opportunities")}</h2>
              </div>
              {available && (
                <a className="diary-button diary-button-secondary" href="/career/applications/new">
                  {tr("Add application")}
                </a>
              )}
            </header>
            {!available && (
              <p className="notice-banner" role="status">
                {tr("Saved applications and progress are unavailable. Reload to try again.")}
              </p>
            )}
            {available && <PipelineCards cards={cards} />}
          </div>
        </article>
        <article className="knowledge-card career-tracker-card">
          <span className="career-card-icon" aria-hidden="true">
            <CalendarClock />
          </span>
          <div>
            <div className="card-kicker">{tr("ACTIVITY")}</div>
            <h2>{tr("Career calendar")}</h2>
            {careerActivities.length > 0 ? (
              <div className="career-activity-groups">
                <section aria-labelledby="career-upcoming-heading">
                  <div className="career-activity-group-heading">
                    <h3 id="career-upcoming-heading">{tr("Upcoming")}</h3>
                    <span>
                      {upcomingActivities.length}{" "}
                      {upcomingActivities.length === 1 ? tr("event") : tr("events")}
                    </span>
                  </div>
                  {upcomingActivities.length > 0 ? (
                    <div className="career-record-list">
                      {upcomingActivities.map((activity) => (
                        <CareerActivityCard activity={activity} key={activity.id} />
                      ))}
                    </div>
                  ) : (
                    <p>{tr("No upcoming career events.")}</p>
                  )}
                </section>

                {pastActivities.length > 0 ? (
                  <details className="career-activity-history">
                    <summary>
                      <span>{tr("Past activity")}</span>
                      <span>
                        {pastActivities.length} {pastActivities.length === 1 ? tr("event") : tr("events")}
                      </span>
                    </summary>
                    <div className="career-record-list">
                      {pastActivities.map((activity) => (
                        <CareerActivityCard activity={activity} past key={activity.id} />
                      ))}
                    </div>
                  </details>
                ) : null}
              </div>
            ) : (
              <p>
                {tr(
                  "No career events are scheduled yet. Interviews, career fairs, networking conversations, and follow-ups can be recorded here.",
                )}
              </p>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
