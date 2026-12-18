"use server";

import { createElement } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-server";
import { changeScheduleDate, deleteSchedule, saveSchedule, setCompletion } from "@/lib/schedule";
import { entryKey, ScheduleError, scheduleDraft, schedulePath } from "@/lib/schedule-format";
import { RecurringScheduleEntryCard, ScheduleEntryCard } from "@/components/schedule-entry";

function refreshSchedule() {
  revalidatePath("/schedule");
  revalidatePath("/");
}

export async function toggleCompletion(data: FormData) {
  await requireSession("owner");
  let destination;
  try {
    const key = entryKey(data.get("kind"), data.get("id"));
    const op = data.get("operation");
    if (op !== "complete" && op !== "undo") throw new ScheduleError("invalid");
    await setCompletion(data, op === "complete");
    refreshSchedule();
    destination = schedulePath(key);
  } catch (error) {
    if (!(error instanceof ScheduleError)) throw error;
    destination = "/schedule?error=" + error.code;
  }
  redirect(destination);
}

export async function submitSchedule(data: FormData) {
  await requireSession("owner");
  try {
    const op = data.get("operation");
    if (op === "delete") {
      await deleteSchedule(data);
      refreshSchedule();
      return { location: "/schedule?deleted=1" };
    }
    const key = op === "date" ? await changeScheduleDate(data) : await saveSchedule(data);
    refreshSchedule();
    return {
      location:
        op === "create" && data.get("another") === "yes"
          ? "/schedule/new?saved=" + key.id
          : schedulePath(key),
    };
  } catch (error) {
    if (!(error instanceof ScheduleError)) throw error;
    return { error: error.code };
  }
}

// Render only this form's draft. No lookup or write, no raw database record in the response.
export async function previewSchedule(data: FormData) {
  await requireSession("owner");
  try {
    const entry = scheduleDraft(data);
    return {
      card:
        entry.kind === "recurring"
          ? createElement(RecurringScheduleEntryCard, { entry })
          : createElement(ScheduleEntryCard, { entry }),
    };
  } catch (error) {
    if (!(error instanceof ScheduleError)) throw error;
    return { error: error.code };
  }
}
