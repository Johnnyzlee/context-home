import "server-only";
import { sample } from "@/lib/demo-language";
import { isDemo } from "@/lib/database-config";

import { dateKeyInHongKong } from "@/lib/calendar";

export type CareerTrack = "full-time" | "internship";

export type CareerOpportunityStatus = "watching" | "preparing" | "applied" | "interviewing" | "closed";

export type CareerOpportunity = {
  id: string;
  organization: string;
  role: string;
  track: CareerTrack;
  trackDetail?: string;
  location?: string;
  status: CareerOpportunityStatus;
  notes?: string;
  nextAction?: string;
  language?: CareerContentLanguage;
  history?: readonly { date: string; description: string }[];
  tags: readonly string[];
};

export type CareerContentLanguage = "zh-CN";

export type CareerActivity = {
  id: string;
  title: string;
  date: string;
  endsOn?: string;
  time?: string;
  location?: string;
  kind: "assessment" | "career-fair" | "interview" | "networking" | "other";
  status?: "registered" | "confirmed" | "tentative";
  note?: string;
  language?: CareerContentLanguage;
  email?: {
    subject: string;
    sender: string;
    sentAt: string;
    url?: string;
  };
};

export const careerTrackLabels: Record<CareerTrack, string> = {
  "full-time": "Full-time",
  internship: "Internship",
};

export const careerStatusLabels: Record<CareerOpportunityStatus, string> = {
  watching: "Watching",
  preparing: "Preparing",
  applied: "Applied",
  interviewing: "Interviewing",
  closed: "Closed",
};

export const careerActivityLabels: Record<CareerActivity["kind"], string> = {
  assessment: "Assessment",
  "career-fair": "Career fair",
  interview: "Interview",
  networking: "Networking",
  other: "Other",
};

export const careerActivityStatusLabels: Record<NonNullable<CareerActivity["status"]>, string> = {
  registered: "Registered",
  confirmed: "Confirmed",
  tentative: "Tentative",
};

export const careerDocuments: readonly { id: string; title: string; href: string }[] = [];
export const careerOpportunities: readonly CareerOpportunity[] = [];
export const careerActivities: readonly CareerActivity[] = isDemo()
  ? [
      {
        id: "radio-portfolio",
        title: sample("Portfolio chat with Harbor Radio"),
        date: dateKeyInHongKong(new Date(Date.now() + 4 * 86400000)),
        time: "13:30",
        location: sample("Studio 3"),
        kind: "interview",
        status: "confirmed",
        note: sample("Ask how the team gets permission to share street recordings."),
      },
    ]
  : [];

function getCareerActivityEndDate(activity: CareerActivity) {
  return activity.endsOn ?? activity.date;
}

export function getUpcomingCareerActivities(
  referenceDate = new Date(),
  activities: readonly CareerActivity[] = careerActivities,
) {
  const today = dateKeyInHongKong(referenceDate);

  return activities
    .filter((activity) => getCareerActivityEndDate(activity) >= today)
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function getPastCareerActivities(
  referenceDate = new Date(),
  activities: readonly CareerActivity[] = careerActivities,
) {
  const today = dateKeyInHongKong(referenceDate);

  return activities
    .filter((activity) => getCareerActivityEndDate(activity) < today)
    .sort((left, right) => right.date.localeCompare(left.date));
}
