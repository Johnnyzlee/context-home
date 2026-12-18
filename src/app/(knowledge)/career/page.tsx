import { PipelineCards } from "@/components/pipeline-cards";
import { PlanningText } from "@/components/planning-text";
import { getApplicationCards } from "@/lib/career-progress";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, BrainCircuit, CalendarClock, ChartNoAxesCombined, Network, Search } from "lucide-react";

import { CareerActivityCard } from "@/components/career-activity";
import { PageHeading, SectionHeading } from "@/components/knowledge-ui";
import {
  careerActivities, careerDocuments,
  getPastCareerActivities,
  getUpcomingCareerActivities,
} from "@/content/career";
import { AI_ROOT, AI_TITLE } from "@/lib/ai-format";
import { OTHERS_ROOT, OTHERS_TITLE } from "@/lib/others-format";
import { LayoutGrid } from "lucide-react";
import "@/components/career-industries.css";
import { requireSession } from "@/lib/auth-server";

export default async function CareerPage() {
  await requireSession("owner");
  const { cards, available } = await getApplicationCards();
  const now = new Date();
  const upcomingActivities = getUpcomingCareerActivities(now,careerActivities);
  const pastActivities = getPastCareerActivities(now,careerActivities);

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="CAREER PLANNING"
        title="Career"
        description="Keep core documents, full-time and internship opportunities, applications, and career activity together."
        actions={
          <span className="count-chip">
            <BriefcaseBusiness aria-hidden="true" />
            Owner only
          </span>
        }
      />


      <nav className="career-industry-links" aria-label="Career industries">
        <Link className="quant-career-entry" href="/career/quant">
          <span className="career-card-icon" aria-hidden="true"><ChartNoAxesCombined /></span>
          <span>Quant Research</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href="/career/crypto">
          <span className="career-card-icon" aria-hidden="true"><Network /></span>
          <span>Crypto</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href={AI_ROOT}>
          <span className="career-card-icon" aria-hidden="true"><BrainCircuit /></span>
          <span>{AI_TITLE}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
        <Link className="quant-career-entry" href={OTHERS_ROOT}>
          <span className="career-card-icon" aria-hidden="true"><LayoutGrid /></span>
          <span>{OTHERS_TITLE}</span>
          <ArrowRight className="quant-career-arrow" aria-hidden="true" />
        </Link>
      </nav>

      <div className="career-document-cards">
        <section className="knowledge-card career-document-card" aria-label="Resume">
          <SectionHeading
            title="Resume"
            description={careerDocuments.length ? "Saved document links." : "No documents linked."}
          />
          <ul className="career-resume-list">
            {careerDocuments.map((document) => (
              <li key={document.id} id={`career-document-${document.id}`}>
                <a
                  className="text-link"
                  href={document.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <PlanningText>{document.title}</PlanningText> <ArrowUpRight aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="career-columns" aria-label="Career tracking">
        <article className="knowledge-card career-tracker-card">
          <span className="career-card-icon" aria-hidden="true"><Search /></span>
          <div className="career-pipeline-content">
            <header className="career-pipeline-heading" id="career-pipeline">
              <div><div className="card-kicker">PIPELINE</div><h2>Applications &amp; opportunities</h2></div>
              {available && <a className="diary-button diary-button-secondary" href="/career/applications/new">Add application</a>}
            </header>
            {!available && <p className="notice-banner" role="status">Saved applications and progress are unavailable. Reload to try again.</p>}
            {available && <PipelineCards cards={cards} />}
          </div>
        </article>
        <article className="knowledge-card career-tracker-card">
          <span className="career-card-icon" aria-hidden="true"><CalendarClock /></span>
          <div>
            <div className="card-kicker">ACTIVITY</div>
            <h2>Career calendar</h2>
            {careerActivities.length > 0 ? (
              <div className="career-activity-groups">
                <section aria-labelledby="career-upcoming-heading">
                  <div className="career-activity-group-heading">
                    <h3 id="career-upcoming-heading">Upcoming</h3>
                    <span>
                      {upcomingActivities.length} {upcomingActivities.length === 1 ? "event" : "events"}
                    </span>
                  </div>
                  {upcomingActivities.length > 0 ? (
                    <div className="career-record-list">
                      {upcomingActivities.map((activity) => (
                        <CareerActivityCard activity={activity} key={activity.id} />
                      ))}
                    </div>
                  ) : (
                    <p>No upcoming career events.</p>
                  )}
                </section>

                {pastActivities.length > 0 ? (
                  <details className="career-activity-history">
                    <summary>
                      <span>Past activity</span>
                      <span>
                        {pastActivities.length} {pastActivities.length === 1 ? "event" : "events"}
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
              <p>No career events are scheduled yet. Interviews, career fairs, networking conversations, and follow-ups can be recorded here.</p>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
