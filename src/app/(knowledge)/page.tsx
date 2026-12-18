import { getTranslations } from "@/lib/i18n/server";
import { HomeContext } from "@/components/home-context";
import { CalendarDays } from "lucide-react";

import { PageHeading } from "@/components/knowledge-ui";
import { WeeklyOverviewAgenda } from "@/components/weekly-overview";
import { requireSession } from "@/lib/auth-server";
import { getWeeklyOverview } from "@/lib/weekly-overview";

function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatWeekRange(startsOn: string, endsOn: string) {
  const startDate = new Date(`${startsOn}T00:00:00Z`);
  const endDate = new Date(`${endsOn}T00:00:00Z`);
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  const sameMonth = sameYear && startDate.getUTCMonth() === endDate.getUTCMonth();

  if (sameMonth) {
    const startLabel = formatDate(startsOn, { month: "short", day: "numeric" });
    const endDay = formatDate(endsOn, { day: "numeric" });
    return `${startLabel} – ${endDay}, ${endDate.getUTCFullYear()}`;
  }

  const startLabel = formatDate(startsOn, {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  });
  const endLabel = formatDate(endsOn, { month: "short", day: "numeric", year: "numeric" });

  return `${startLabel} – ${endLabel}`;
}

export default async function OverviewPage() {
  const tr = await getTranslations();
  await requireSession("owner");
  const overview = await getWeeklyOverview();

  return (
    <div className="page-stack home-page">
      <PageHeading
        title={tr("Overview")}
        description={
          tr.zh
            ? "未来 14 天 · " +
              new Intl.DateTimeFormat("zh-CN", { timeZone: "UTC", dateStyle: "medium" }).formatRange(
                new Date(overview.startsOn),
                new Date(overview.endsOn),
              )
            : `Next 14 days · ${formatWeekRange(overview.startsOn, overview.endsOn)}`
        }
        actions={
          <span className="count-chip">
            <CalendarDays aria-hidden="true" />
            {overview.itemCount} {overview.itemCount === 1 ? tr("item") : tr("items")}
          </span>
        }
      />
      {overview.storageAvailable && !overview.completionStorageAvailable ? (
        <p className="notice-banner" role="status">
          {tr(
            "Manual completion is unavailable. Completed Schedule items may appear here until storage returns.",
          )}
        </p>
      ) : null}
      <HomeContext />
      {!overview.storageAvailable ? (
        <p className="notice-banner" role="status">
          {tr("Schedule is unavailable. Schedule items are missing from this view.")}
        </p>
      ) : null}
      {!overview.radarStorageAvailable ? (
        <p className="notice-banner" role="status">
          {tr("Radar is unavailable. Radar dates are missing from this view.")}
        </p>
      ) : null}
      <WeeklyOverviewAgenda monthly={overview.monthly} days={overview.days} startsOn={overview.startsOn} />
    </div>
  );
}
