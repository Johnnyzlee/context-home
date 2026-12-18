import { requireSession } from "@/lib/auth-server";
import { ScheduleEditor } from "@/components/schedule-editor";

export default async function EditSchedule({ params }: { params: Promise<{ id: string }> }) {
  await requireSession("owner");
  const { id } = await params;
  return ScheduleEditor({ id });
}
