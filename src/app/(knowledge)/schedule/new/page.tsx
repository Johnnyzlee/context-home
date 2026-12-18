import { requireSession } from "@/lib/auth-server";
import { ScheduleEditor } from "@/components/schedule-editor";

export default async function NewSchedule({
  searchParams,
}: {
  searchParams: Promise<{ copy?: string; pending?: string; saved?: string }>;
}) {
  await requireSession("owner");
  const { copy, pending, saved } = await searchParams;
  return ScheduleEditor({ copy, pending: pending === "1", saved });
}
