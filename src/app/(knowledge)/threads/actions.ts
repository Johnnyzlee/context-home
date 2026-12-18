"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { isThreadId, positivePage, threadIndexLocation, threadOrder } from "@/lib/thread-format";
import {
  changeThreadStatus, createThread, createThreadComment, createThreadEvent,
  deleteThread, deleteThreadComment, deleteThreadEvent, setThreadTags,
  ThreadError, updateThread, updateThreadComment, updateThreadEvent,
} from "@/lib/threads";

export type ThreadActionResult = { error?: string; location?: string };
function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}
function detailLocation(data: FormData, threadId: string, anchor?: string, firstPage = false, comments?: string) {
  const query = new URLSearchParams();
  const back = threadIndexLocation(field(data, "back"));
  if (back !== "/threads") query.set("back", back);
  if (comments && isThreadId(comments)) query.set("comments", comments);
  const order = threadOrder(field(data, "order"));
  if (order !== "date-desc") query.set("order", order);
  if (anchor && isThreadId(anchor)) query.set("event", anchor);
  if (!firstPage && !anchor) {
    const page = positivePage(field(data, "page"));
    if (page > 1) query.set("page", String(page));
  }
  return `/threads/${threadId}${query.size ? `?${query}` : ""}${anchor ? `#event-${anchor}` : ""}`;
}

export async function submitThreadAction(data: FormData): Promise<ThreadActionResult> {
  await requireSession("owner");
  const operation = field(data, "operation");
  let threadId = field(data, "threadId");
  const eventId = field(data, "eventId");
  const commentId = field(data, "commentId");
  const revision = Number(field(data, "revision"));
  const context = { threadId, eventId, commentId, revision, contentFormat: field(data, "contentFormat") || "plain" };
  let anchor: string | undefined;
  let firstPage = false;
  try {
    switch (operation) {
      case "create-thread":
        threadId = await createThread({ title: field(data, "title"), description: field(data, "description"),
          contentFormat: context.contentFormat, tagIds: data.getAll("tagId").filter((value): value is string => typeof value === "string"), newTag: field(data, "newTag") });
        firstPage = true;
        break;
      case "update-thread":
        await updateThread({ ...context, title: field(data, "title"), description: field(data, "description") });
        break;
      case "change-status":
        await changeThreadStatus({ ...context, status: field(data, "status"), reviewOn: field(data, "reviewOn"), note: field(data, "note") });
        firstPage = true;
        break;
      case "set-tags":
        await setThreadTags({ ...context, tagIds: data.getAll("tagId").filter((value): value is string => typeof value === "string"), newTag: field(data, "newTag") });
        break;
      case "delete-thread":
        await deleteThread(context);
        break;
      case "create-event":
        anchor = await createThreadEvent({ ...context, kind: field(data, "kind"), title: field(data, "title"), eventDate: field(data, "eventDate"), body: field(data, "body") });
        firstPage = true;
        break;
      case "update-event":
        await updateThreadEvent({ ...context, kind: field(data, "kind"), title: field(data, "title"), eventDate: field(data, "eventDate"), body: field(data, "body") });
        anchor = eventId;
        break;
      case "delete-event":
        await deleteThreadEvent({ ...context, childRevision: Number(field(data, "childRevision")) });
        break;
      case "create-comment":
        await createThreadComment({ ...context, body: field(data, "body") });
        anchor = eventId;
        break;
      case "update-comment":
        await updateThreadComment({ ...context, body: field(data, "body") });
        anchor = eventId;
        break;
      case "delete-comment":
        await deleteThreadComment(context);
        anchor = eventId;
        break;
      default: throw new ThreadError("invalid-input");
    }
  } catch (error) {
    return { error: error instanceof ThreadError ? error.code : "storage-unavailable" };
  }
  // These routes are force-dynamic and successful forms navigate with a full
  // request. Return only the result instead of streaming an intermediate UI.
  return { location: operation === "delete-thread" ? threadIndexLocation(field(data, "back")) : detailLocation(data, threadId, anchor, firstPage, operation.endsWith("comment") ? eventId : undefined) };
}

// Native form fallback. Enhanced forms retain the browser's typed text on failure.
export async function threadFormAction(data: FormData) {
  const result = await submitThreadAction(data);
  if (result.location) redirect(result.location);
  const threadId = field(data, "threadId");
  const location = isThreadId(threadId) ? detailLocation(data, threadId) : "/threads";
  redirect(`${location}${location.includes("?") ? "&" : "?"}error=${result.error ?? "storage-unavailable"}`);
}
