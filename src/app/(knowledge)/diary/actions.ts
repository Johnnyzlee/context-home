"use server";

import { requireSession } from "@/lib/auth-server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createDiaryEntry,
  createDiaryMessage,
  deleteDiaryEntry,
  deleteDiaryMessage,
  DiaryError,
  updateDiaryEntry,
  updateDiaryMessage,
} from "@/lib/diary";

function stringField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function numberField(formData: FormData, name: string) {
  const value = Number(stringField(formData, name));
  return Number.isSafeInteger(value) ? value : 0;
}

function diaryLocation(
  formData: FormData,
  result: { error?: string; status?: string },
  anchor?: string,
) {
  const params = new URLSearchParams();
  const period = stringField(formData, "returnPeriod");
  const page = numberField(formData, "returnPage");

  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    params.set("period", period);
  }

  if (page > 1) {
    params.set("page", String(page));
  }

  if (result.status) {
    params.set("status", result.status);
  }

  if (result.error) {
    params.set("error", result.error);
  }

  const query = params.size > 0 ? `?${params.toString()}` : "";
  const fragment = anchor ? `#${anchor}` : "";
  return `/diary${query}${fragment}`;
}

function errorCode(error: unknown) {
  return error instanceof DiaryError ? error.code : "storage-unavailable";
}

export type DiaryActionState = {
  error?: string;
  status?: string;
  location?: string;
};

// Errors return feedback only: never echo private bodies or redirect away from
// a failed browser submission. Authorization is independent of the data layer.
export async function submitDiaryAction(
  data: FormData,
): Promise<DiaryActionState> {
  await requireSession("owner");
  const operation = stringField(data, "operation");
  const id = stringField(data, "id");
  const entryId = stringField(data, "entryId");
  const revision = numberField(data, "revision");
  let status: string;
  let anchor: string | undefined;
  try {
    switch (operation) {
      case "create-entry":
        await createDiaryEntry({
          diaryDate: stringField(data, "diaryDate"),
          body: stringField(data, "body"),
        });
        status = "Diary entry created.";
        break;
      case "create-message":
        await createDiaryMessage({ entryId, body: stringField(data, "body") });
        status = "Message posted.";
        break;
      case "update-entry":
        await updateDiaryEntry({
          id,
          revision,
          diaryDate: stringField(data, "diaryDate"),
          body: stringField(data, "body"),
        });
        status = "entry-updated";
        anchor = `entry-${id}`;
        break;
      case "update-message":
        await updateDiaryMessage({
          id,
          revision,
          body: stringField(data, "body"),
        });
        status = "message-updated";
        anchor = `entry-${entryId}`;
        break;
      case "delete-entry":
      case "delete-message":
        if (stringField(data, "confirm_delete") !== "yes")
          throw new DiaryError("invalid-input");
        if (operation === "delete-entry") await deleteDiaryEntry(id, revision, numberField(data, "childRevision"));
        else await deleteDiaryMessage(id, revision);
        status =
          operation === "delete-entry" ? "entry-deleted" : "message-deleted";
        anchor =
          operation === "delete-message" ? `entry-${entryId}` : undefined;
        break;
      default:
        throw new DiaryError("invalid-input");
    }
  } catch (error) {
    return { error: errorCode(error) };
  }
  revalidatePath("/diary");
  return operation.startsWith("create-")
    ? { status }
    : { location: diaryLocation(data, { status }, anchor) };
}

export async function diaryFormAction(data: FormData) {
  const result = await submitDiaryAction(data);
  redirect(result.location ?? diaryLocation(data, result));
}
