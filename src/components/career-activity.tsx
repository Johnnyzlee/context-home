import { useTranslations } from "@/lib/i18n/server";
import { PlanningText } from "@/components/planning-text";
import { Clock3, ExternalLink, Mail, MapPin } from "lucide-react";

import { CopyEmailSubjectButton } from "@/components/copy-email-subject-button";
import { careerActivityLabels, careerActivityStatusLabels, type CareerActivity } from "@/content/career";

function emailWebpageUrl(value?: string) {
  if (!value || !/^https?:\/\//i.test(value) || /[\u0000-\u0020\u007f\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    return !url.username && !url.password ? value : undefined;
  } catch {
    return undefined;
  }
}

function formatDate(locale: string, date: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatActivityDate(locale: string, activity: CareerActivity) {
  return activity.endsOn
    ? `${formatDate(locale, activity.date)} – ${formatDate(locale, activity.endsOn)}`
    : formatDate(locale, activity.date);
}

export function CareerActivityCard({ activity, past = false }: { activity: CareerActivity; past?: boolean }) {
  const tr = useTranslations();
  const emailUrl = emailWebpageUrl(activity.email?.url);
  return (
    <article
      className={`career-record career-activity-record${past ? " career-activity-record-past" : ""}`}
      id={`career-activity-${activity.id}`}
    >
      <div className="career-record-meta">
        <span>{tr(careerActivityLabels[activity.kind])}</span>
        {activity.status ? (
          <span className="career-activity-status">{tr(careerActivityStatusLabels[activity.status])}</span>
        ) : null}
        <time dateTime={activity.date}>{formatActivityDate(tr.locale, activity)}</time>
      </div>
      <h4 id={`activity-title-${activity.id}`}>
        <PlanningText fallback={activity.language}>{activity.title}</PlanningText>
      </h4>
      {activity.time || activity.location ? (
        <div className="career-activity-details">
          {activity.time ? (
            <span>
              <Clock3 aria-hidden="true" />
              <PlanningText fallback={activity.language}>{activity.time}</PlanningText>
            </span>
          ) : null}
          {activity.location ? (
            <span>
              <MapPin aria-hidden="true" />
              <PlanningText fallback={activity.language}>{activity.location}</PlanningText>
            </span>
          ) : null}
        </div>
      ) : null}
      {activity.note ? (
        <p>
          <PlanningText fallback={activity.language}>{activity.note}</PlanningText>
        </p>
      ) : null}
      {activity.email ? (
        <aside
          className="career-email-reference"
          aria-labelledby={`email-heading-${activity.id} activity-title-${activity.id}`}
        >
          <div className="career-email-heading">
            <Mail aria-hidden="true" />
            <span id={`email-heading-${activity.id}`}>{tr("Email reference")}</span>
            {emailUrl ? (
              <a
                className="career-email-link"
                href={emailUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={tr("Open email")}
                title={tr("Open email")}
              >
                <ExternalLink aria-hidden="true" />
              </a>
            ) : null}
          </div>
          <dl>
            <div className="career-email-subject-row">
              <dt>{tr("Subject")}</dt>
              <dd>
                <span data-email-subject>
                  <PlanningText fallback={activity.language}>{activity.email.subject}</PlanningText>
                </span>
                <CopyEmailSubjectButton />
              </dd>
            </div>
            <div>
              <dt>{tr("Sender")}</dt>
              <dd>
                <PlanningText fallback={activity.language}>{activity.email.sender}</PlanningText>
              </dd>
            </div>
            <div>
              <dt>{tr("Sent")}</dt>
              <dd>
                <time dateTime={activity.email.sentAt}>{activity.email.sentAt}</time>
              </dd>
            </div>
          </dl>
        </aside>
      ) : null}
    </article>
  );
}
