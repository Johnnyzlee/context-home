import { ArrowLeft, ArrowRight, MessageSquareText } from "lucide-react";
import { threadFormAction } from "@/app/(knowledge)/threads/actions";
import { ThreadSubmit } from "@/components/thread-controls";
import { MarkdownEditorControls } from "@/components/thread-editor";
import { ThreadContent } from "@/components/thread-markdown";
import { threadExcerpt, type ContentFormat } from "@/lib/thread-markdown";
import { contentLanguage } from "@/lib/diary-format";
import { threadKindLabels, threadStatusLabels, threadTimestamp, type ThreadStatus } from "@/lib/thread-format";
import type { ThreadEvent, ThreadTag, WorkspaceThread } from "@/lib/threads";

export type ThreadFormContext = { threadId?: string; back?: string; page?: number; order?: string };
export function ThreadForm({ operation, context = {}, eventId, commentId, revision, childRevision, label, secondary, confirmation, iconOnly, children }: {
  operation: string; context?: ThreadFormContext; eventId?: string; commentId?: string; revision?: number; childRevision?: number;
  label: string; secondary?: boolean; confirmation?: string; iconOnly?: boolean; children?: React.ReactNode;
}) {
  return <form action={threadFormAction} className={`diary-form thread-form${iconOnly ? " thread-delete-form" : ""}`}>
    <input type="hidden" name="operation" value={operation} />
    {Object.entries({ ...context, eventId, commentId, revision, childRevision }).map(([name, value]) => value !== undefined ? <input key={name} type="hidden" name={name} value={value} /> : null)}
    {children}
    <ThreadSubmit label={label} secondary={secondary} confirmation={confirmation} iconOnly={iconOnly} />
  </form>;
}
export function TextField({ id, name, label, value = "", max = 160, required = false, multiline = false, rows = 4, placeholder }: {
  id: string; name: string; label: string; value?: string; max?: number; required?: boolean; multiline?: boolean; rows?: number; placeholder?: string;
}) {
  return <div className="diary-field"><label htmlFor={id}>{label}</label>{multiline
    ? <textarea id={id} name={name} defaultValue={value} maxLength={max} required={required} rows={rows} placeholder={placeholder} lang={contentLanguage(value)} />
    : <input id={id} name={name} defaultValue={value} maxLength={max} required={required} placeholder={placeholder} lang={contentLanguage(value)} />}</div>;
}
export function MarkdownField({ id, name, label, value = "", format = "markdown", max = 5000, required = false, rows = 4, placeholder }: {
  id: string; name: string; label: string; value?: string; format?: ContentFormat; max?: number; required?: boolean; rows?: number; placeholder?: string;
}) {
  return <div className="diary-field markdown-editor">
    <div className="markdown-field-heading"><label htmlFor={id}>{label}</label><div className="markdown-format"><label htmlFor={`${id}-format`}>Format</label><select id={`${id}-format`} name="contentFormat" defaultValue={format}><option value="markdown">Markdown</option><option value="plain">Plain text</option></select></div></div>
    <MarkdownEditorControls inputId={id} initialFormat={format} />
    <textarea id={id} name={name} defaultValue={value} maxLength={max} required={required} rows={rows} placeholder={placeholder} lang={contentLanguage(value)} aria-describedby={`${id}-help`} />
    <p className="diary-field-help" id={`${id}-help`}>Markdown supports links, lists, and formatting. Preview before saving. Plain text preserves literal symbols.</p>
  </div>;
}
export function TagFields({ tags, selected = [], prefix }: { tags: ThreadTag[]; selected?: ThreadTag[]; prefix: string }) {
  return <>
    {tags.length ? <fieldset className="thread-tag-field"><legend>Tags</legend><div className="thread-tags">
      {tags.map(tag => <label className="thread-tag-choice" key={tag.id}><input name="tagId" type="checkbox" value={tag.id} defaultChecked={selected.some(item => item.id === tag.id)} /><span lang={contentLanguage(tag.name)}>{tag.name}</span></label>)}
    </div></fieldset> : null}
    <TextField id={`${prefix}-new-tag`} name="newTag" label="New tag (optional)" max={30} placeholder="Create and attach a tag" />
    <p className="diary-field-help">Up to 12 tags per thread. Tag names can use your preferred language.</p>
  </>;
}
export function ThreadTags({ tags }: { tags: ThreadTag[] }) {
  return <div className="thread-tags">{tags.length ? tags.map(tag => <span className="thread-tag" key={tag.id} lang={contentLanguage(tag.name)}>#{tag.name}</span>) : <span className="thread-tag">Untagged</span>}</div>;
}
export function ThreadStatusBadge({ status }: { status: ThreadStatus }) {
  return <span className={`thread-status thread-status-${status}`}>{threadStatusLabels[status]}</span>;
}
export function ThreadIndexCard({ thread, back, today }: { thread: WorkspaceThread; back: string; today: string }) {
  const href = `/threads/${thread.id}${back !== "/threads" ? `?back=${encodeURIComponent(back)}` : ""}`;
  return <article className="knowledge-card thread-index-card"><a href={href}>
    <div className="thread-index-heading"><h2 lang={contentLanguage(thread.title)}>{thread.title}</h2><ThreadStatusBadge status={thread.status} /><ArrowRight aria-hidden="true" /></div>
    {thread.latest ? <p className="thread-index-preview" lang={contentLanguage(thread.latest)}>{thread.latest}</p> : <p className="thread-index-preview">No updates yet</p>}
    <p className="thread-meta">{thread.eventCount} {thread.eventCount === 1 ? "update" : "updates"} · {thread.commentCount} {thread.commentCount === 1 ? "comment" : "comments"} · Updated {threadTimestamp(thread.updatedAt)} HKT</p>
    <ThreadTags tags={thread.tags} />
    {thread.reviewOn ? <p className={`thread-review${thread.reviewOn <= today ? " thread-review-due" : ""}`}>{thread.reviewOn <= today ? "Review due" : "Review on"} · {thread.reviewOn}</p> : null}
  </a></article>;
}
export function EventFields({ prefix, event }: { prefix: string; event?: ThreadEvent }) {
  return <>
    <div className="thread-field-row">
      <div className="diary-field"><label htmlFor={`${prefix}-kind`}>Type</label><select id={`${prefix}-kind`} name="kind" defaultValue={event?.kind ?? "update"}>{Object.entries(threadKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <div className="diary-field"><label htmlFor={`${prefix}-date`}>Event date (optional)</label><input type="date" id={`${prefix}-date`} name="eventDate" min="1900-01-01" max="2100-12-31" defaultValue={event?.eventDate ?? ""} /></div>
    </div>
    <TextField id={`${prefix}-title`} name="title" label="Title (optional)" value={event?.title} />
    <MarkdownField id={`${prefix}-body`} name="body" label="Content" rows={8} required max={20_000} value={event?.body} format={event?.contentFormat} placeholder="What happened, what changed, or what is on your mind…" />
    <p className="diary-field-help">Up to 20,000 characters. Leave the event date blank when there is no specific date.</p>
  </>;
}
export function ThreadBody({ body, format, record = false }: { body: string; format: ContentFormat; record?: boolean }) {
  if (body.length <= 600) return <ThreadContent body={body} format={format} className="thread-body" />;
  const excerpt = threadExcerpt(body, format);
  return <details className="thread-long-body"><summary><span className="thread-body-preview" lang={contentLanguage(body)}>{excerpt || "Formatted content"}</span><span className="thread-read-more">{record ? "Read full record" : "Read full update"}</span><span className="thread-read-less">Collapse content</span></summary><ThreadContent body={body} format={format} className="thread-body" /></details>;
}
export function ThreadEventCard({ event, context, openComments = false }: { event: ThreadEvent; context: ThreadFormContext; openComments?: boolean }) {
  if (event.kind === "status") return <li className="thread-timeline-status" id={`event-${event.id}`}><span>{threadStatusLabels[event.fromStatus!]} → {threadStatusLabels[event.toStatus!]}</span><time dateTime={event.createdAt}>{threadTimestamp(event.createdAt)} HKT</time>{event.body ? <p lang={contentLanguage(event.body)}>{event.body}</p> : null}</li>;
  return <li className="thread-timeline-item" id={`event-${event.id}`}><article className="knowledge-card thread-event">
    <header className="thread-event-heading"><div><p className="thread-meta">{event.eventDate ? <time dateTime={event.eventDate}>{event.eventDate}</time> : "No event date"} · {threadKindLabels[event.kind]}</p>{event.title ? <h2 lang={contentLanguage(event.title)}>{event.title}</h2> : null}</div><ThreadForm operation="delete-event" context={context} eventId={event.id} revision={event.revision} childRevision={event.childRevision} label="Delete update" iconOnly confirmation="Delete this update and all its comments? This cannot be undone." /></header>
    <ThreadBody body={event.body} format={event.contentFormat} record={event.kind === "email"} />
    <p className="thread-meta">Added {threadTimestamp(event.createdAt)} HKT{event.revision > 1 ? ` · Edited ${threadTimestamp(event.updatedAt)} HKT` : ""}</p>
    <details className="thread-edit"><summary>Edit update</summary><ThreadForm operation="update-event" context={context} eventId={event.id} revision={event.revision} label="Save update"><EventFields prefix={`edit-${event.id}`} event={event} /></ThreadForm></details>
    <details className="thread-comments" open={openComments}><summary><MessageSquareText aria-hidden="true" /> {event.comments.length ? `${event.comments.length} ${event.comments.length === 1 ? "comment" : "comments"}` : "Add a comment"}</summary>
      <ol className="thread-comment-list">{event.comments.map(comment => <li className="thread-comment" key={comment.id}>
        <ThreadContent body={comment.body} format={comment.contentFormat} className="thread-comment-body" />
        <p className="thread-meta">{threadTimestamp(comment.createdAt)} HKT{comment.revision > 1 ? ` · Edited ${threadTimestamp(comment.updatedAt)} HKT` : ""}</p>
        <details className="thread-edit"><summary>Edit comment</summary><ThreadForm operation="update-comment" context={context} eventId={event.id} commentId={comment.id} revision={comment.revision} label="Save comment" secondary><MarkdownField id={`comment-${comment.id}`} name="body" label="Comment" max={5000} required value={comment.body} format={comment.contentFormat} /></ThreadForm>
          <ThreadForm operation="delete-comment" context={context} eventId={event.id} commentId={comment.id} revision={comment.revision} label="Delete comment" secondary confirmation="Delete this comment? This cannot be undone." />
        </details>
      </li>)}</ol>
      <ThreadForm operation="create-comment" context={context} eventId={event.id} label="Add comment" secondary><MarkdownField id={`new-comment-${event.id}`} name="body" label="Leave a thought" rows={3} max={5000} required placeholder="Add a thought, response, or follow-up…" /></ThreadForm>
    </details>
  </article></li>;
}
export function ThreadPagination({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  if (totalPages < 2) return null;
  return <nav className="diary-pagination" aria-label="Thread pages">{page > 1 ? <a href={href(page - 1)}><ArrowLeft aria-hidden="true" /> Previous</a> : <span aria-disabled="true">Previous</span>}<strong>{page} / {totalPages}</strong>{page < totalPages ? <a href={href(page + 1)}>Next <ArrowRight aria-hidden="true" /></a> : <span aria-disabled="true">Next</span>}</nav>;
}
export function ThreadStorageUnavailable() {
  return <section className="knowledge-card empty-state"><MessageSquareText aria-hidden="true" /><h2>Threads are unavailable</h2><p>Private storage could not be reached. Try again later.</p></section>;
}
export function ThreadFeedback({ error }: { error?: string }) {
  if (!error) return null;
  const messages: Record<string, string> = { conflict: "This item changed. Refresh before trying again.", "invalid-input": "Check the fields, dates, and text limits.", "not-found": "This item no longer exists.", "status-unchanged": "Choose a different status, or clear the reason to change only the review date." };
  return <p className="diary-inline-error" role="alert">{messages[error] ?? "Threads could not be saved. Try again later."}</p>;
}
