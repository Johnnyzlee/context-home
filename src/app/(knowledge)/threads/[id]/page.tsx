import { ArrowLeft, Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { MarkdownField, EventFields, TagFields, TextField, ThreadEventCard, ThreadFeedback, ThreadForm, ThreadPagination, ThreadStatusBadge, ThreadStorageUnavailable, ThreadTags } from "@/components/thread-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { ThreadContent } from "@/components/thread-markdown";
import { ThreadOrderControl } from "@/components/thread-controls";
import { contentLanguage } from "@/lib/diary-format";
import { positivePage, threadIndexLocation, threadOrder, threadStatusLabels, threadTimestamp } from "@/lib/thread-format";
import { getThreadDetail, ThreadError } from "@/lib/threads";

export const metadata = { title: "Thread" };
type Params = Record<string, string | string[] | undefined>;
function first(value: Params[string]) { return Array.isArray(value) ? value[0] : value; }

export default async function ThreadDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  await requireSession("owner");
  const { id } = await params;
  const query = await searchParams;
  const back = threadIndexLocation(first(query.back) ?? "");
  const order = threadOrder(first(query.order));
  let data;
  try { data = await getThreadDetail(id, { page: positivePage(first(query.page)), order, focusEventId: first(query.event) }); }
  catch (error) {
    if (error instanceof ThreadError && error.code === "not-found") notFound();
    return <div className="page-stack"><a href={back} className="note-back-link"><ArrowLeft aria-hidden="true" /> Threads</a><ThreadStorageUnavailable /></div>;
  }
  const { thread } = data;
  const context = { threadId: id, back, page: data.page, order };
  const today = dateKeyInHongKong(new Date());
  const href = (page: number) => {
    const next = new URLSearchParams();
    if (back !== "/threads") next.set("back", back);
    if (page > 1) next.set("page", String(page));
    if (order !== "date-desc") next.set("order", order);
    return `/threads/${id}${next.size ? `?${next}` : ""}`;
  };
  return <div className="page-stack threads-page thread-detail-page">
    <a href={back} className="note-back-link"><ArrowLeft aria-hidden="true" /> Threads</a>
    <ThreadFeedback error={first(query.error)} />
    <header className="thread-detail-heading">
      <div className="thread-title-row"><h1 lang={contentLanguage(thread.title)}>{thread.title}</h1><div className="thread-header-actions"><ThreadStatusBadge status={thread.status} /><ThreadForm operation="delete-thread" context={context} revision={thread.revision} label="Delete thread" iconOnly confirmation="Delete this thread, all its updates, and all comments? This cannot be undone." /></div></div>
      {thread.description ? <ThreadContent body={thread.description} format={thread.contentFormat} className="thread-description" /> : null}
      <ThreadTags tags={thread.tags} />
      <p className="thread-meta">Updated {threadTimestamp(thread.updatedAt)} HKT</p>
      {thread.reviewOn ? <p className={`thread-review${thread.reviewOn <= today ? " thread-review-due" : ""}`}>{thread.reviewOn <= today ? "Review due" : "Review on"} · {thread.reviewOn}</p> : null}
    </header>
    <div className="thread-settings">
      <details className="thread-edit" name="thread-settings"><summary>Edit thread</summary><ThreadForm operation="update-thread" context={context} revision={thread.revision} label="Save thread"><TextField id="thread-title" name="title" label="Title" value={thread.title} required /><MarkdownField id="thread-description" name="description" label="Background (optional)" value={thread.description} format={thread.contentFormat} max={5000} /></ThreadForm></details>
      <details className="thread-edit" name="thread-settings"><summary>Change status</summary><ThreadForm operation="change-status" context={context} revision={thread.revision} label="Save status">
        <div className="thread-field-row"><div className="diary-field"><label htmlFor="thread-status">Status</label><select id="thread-status" name="status" defaultValue={thread.status}>{Object.entries(threadStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><div className="diary-field"><label htmlFor="thread-review">Review on (optional)</label><input id="thread-review" name="reviewOn" type="date" min="1900-01-01" max="2100-12-31" defaultValue={thread.reviewOn ?? ""} /></div></div>
        <p className="diary-field-help">Review dates apply to On hold. When due, the thread is marked for review and keeps its status until you change it.</p>
        <TextField id="thread-status-note" name="note" label="Reason for the status change (optional)" multiline rows={3} max={2000} />
      </ThreadForm></details>
      <details className="thread-edit" name="thread-settings"><summary>Edit tags</summary><ThreadForm operation="set-tags" context={context} revision={thread.revision} label="Save tags"><TagFields tags={data.tags} selected={thread.tags} prefix="thread-edit" /></ThreadForm></details>
    </div>
    <details className="knowledge-card diary-composer" open={data.count === 0}><summary><Plus aria-hidden="true" /> Add update</summary><div className="diary-create-form"><ThreadForm operation="create-event" context={context} label="Add update"><EventFields prefix="new-event" /></ThreadForm></div></details>
    <div className="thread-timeline-toolbar"><span className="thread-meta">{data.count} timeline {data.count === 1 ? "item" : "items"}</span><ThreadOrderControl threadId={id} back={back} order={order} /></div>
    {data.events.length ? <ol className="thread-timeline">{data.events.map(event => <ThreadEventCard key={event.id} event={event} context={context} openComments={first(query.comments) === event.id} />)}</ol>
      : <div className="knowledge-card empty-state"><h2>No updates yet</h2><p>Add an event, a piece of progress, or a thought. Dates and titles are optional.</p></div>}
    <ThreadPagination page={data.page} totalPages={data.totalPages} href={href} />
  </div>;
}
