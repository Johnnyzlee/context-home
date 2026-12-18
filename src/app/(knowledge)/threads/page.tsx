import { getTranslations } from "@/lib/i18n/server";
import { GitBranch, Plus } from "lucide-react";
import { PageHeading } from "@/components/knowledge-ui";
import { ThreadFilterEnhancer } from "@/components/thread-controls";
import {
  MarkdownField,
  TagFields,
  TextField,
  ThreadFeedback,
  ThreadForm,
  ThreadIndexCard,
  ThreadPagination,
  ThreadStorageUnavailable,
} from "@/components/thread-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { contentLanguage } from "@/lib/diary-format";
import { positivePage, threadIndexLocation, threadStatusLabels } from "@/lib/thread-format";
import { getThreadIndex } from "@/lib/threads";

export const metadata = { title: "Threads" };
type Params = Record<string, string | string[] | undefined>;
function first(value: Params[string]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ThreadsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const tr = await getTranslations();
  await requireSession("owner");
  const params = await searchParams;
  const rawTags = params.tag ? (Array.isArray(params.tag) ? params.tag : [params.tag]) : [];
  let data;
  try {
    data = await getThreadIndex({
      filtered: first(params.filter) === "1",
      selectedTags: rawTags,
      showUntagged: first(params.untagged) === "1",
      state: first(params.state),
      page: positivePage(first(params.page)),
    });
  } catch {
    return (
      <div className="page-stack">
        <PageHeading title={tr("Threads")} description={tr("Follow the things that unfold over time.")} />
        <ThreadStorageUnavailable />
      </div>
    );
  }
  const today = dateKeyInHongKong(new Date());
  const query = new URLSearchParams();
  if (data.filtered) {
    query.set("filter", "1");
    data.selected.forEach((tag) => query.append("tag", tag));
    if (data.showUntagged) query.set("untagged", "1");
  }
  if (data.state !== "open") query.set("state", data.state);
  const href = (page: number, state = data.state) => {
    const next = new URLSearchParams(query);
    if (state === "open") next.delete("state");
    else next.set("state", state);
    if (page > 1) next.set("page", String(page));
    else next.delete("page");
    return threadIndexLocation(`/threads?${next}`);
  };
  const back = href(data.page);
  const selected = (tagId: string) => !data.filtered || data.selected.includes(tagId);
  const allSelected = data.tags.every((tag) => selected(tag.id)) && data.showUntagged;
  return (
    <div className="page-stack threads-page">
      <PageHeading
        eyebrow={tr("ONGOING STORIES")}
        title={tr("Threads")}
        description={tr("Keep events, progress, and thoughts together. Pick a thread to continue its story.")}
        actions={
          <span className="count-chip">
            <GitBranch aria-hidden="true" /> {tr("Owner view")}
          </span>
        }
      />
      <ThreadFeedback error={first(params.error)} />
      <details
        className="knowledge-card diary-composer"
        open={data.tags.length === 0 && data.total === 0 && data.closedCount === 0}
      >
        <summary>
          <Plus aria-hidden="true" /> {tr("New thread")}
        </summary>
        <div className="diary-create-form">
          <ThreadForm operation="create-thread" context={{ back }} label={tr("Create thread")}>
            <TextField
              id="thread-new-title"
              name="title"
              label={tr("Title")}
              required
              placeholder={tr("What would you like to keep track of?")}
            />
            <MarkdownField
              id="thread-new-description"
              name="description"
              label={tr("Background (optional)")}
              max={5000}
              placeholder={tr("A little context to return to later…")}
            />
            <TagFields tags={data.tags} prefix="thread-create" />
          </ThreadForm>
        </div>
      </details>
      <section aria-label={tr("Thread list")}>
        <form id="thread-filters" action="/threads" method="get" className="thread-filters">
          <input type="hidden" name="filter" value="1" />
          <fieldset className="thread-tag-field">
            <legend>{tr("Show tags")}</legend>
            <div className="thread-tags">
              <label className="thread-tag-choice">
                <input type="checkbox" data-all-tags defaultChecked={allSelected} /> {tr("All")}
              </label>
              {data.tags.map((tag) => (
                <label className="thread-tag-choice" key={tag.id}>
                  <input
                    type="checkbox"
                    name="tag"
                    value={tag.id}
                    data-tag-choice
                    defaultChecked={selected(tag.id)}
                  />
                  <span lang={contentLanguage(tag.name)}>{tag.name}</span>
                </label>
              ))}
              <label className="thread-tag-choice">
                <input
                  type="checkbox"
                  name="untagged"
                  value="1"
                  data-tag-choice
                  defaultChecked={data.showUntagged}
                />{" "}
                {tr("Untagged")}
              </label>
            </div>
            <p className="diary-field-help">
              {tr("Threads with an unchecked tag are hidden, even when their other tags are selected.")}
            </p>
          </fieldset>
          <div className="thread-filter-footer">
            <label htmlFor="thread-state">{tr("Status")}</label>
            <select id="thread-state" name="state" defaultValue={data.state}>
              <option value="open">{tr("All open")}</option>
              {Object.entries(threadStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {tr(label)}
                </option>
              ))}
            </select>
            <button type="submit" className="diary-button diary-button-secondary">
              {tr("Apply filters")}
            </button>
            <span className="thread-meta">
              {data.total} {data.total === 1 ? tr("thread") : tr("threads")}
            </span>
          </div>
          <ThreadFilterEnhancer />
        </form>
        {data.threads.length ? (
          <div className="thread-index-list">
            {data.threads.map((thread) => (
              <ThreadIndexCard key={thread.id} thread={thread} back={back} today={today} />
            ))}
          </div>
        ) : (
          <div className="knowledge-card empty-state">
            <GitBranch aria-hidden="true" />
            <h2>{data.filtered ? tr("No threads match these filters") : tr("No threads yet")}</h2>
            <p>
              {data.filtered
                ? tr("Select more tags or change the status filter.")
                : tr("Create a thread for something you want to follow over time.")}
            </p>
          </div>
        )}
        <ThreadPagination page={data.page} totalPages={data.totalPages} href={href} />
        {data.state === "open" && data.closedCount > 0 ? (
          <details className="thread-closed">
            <summary>
              {tr("Closed ·")} {data.closedCount}
            </summary>
            <div className="thread-index-list">
              {data.closed.map((thread) => (
                <ThreadIndexCard key={thread.id} thread={thread} back={back} today={today} />
              ))}
            </div>
            {data.closedCount > data.closed.length ? (
              <a className="text-link" href={href(1, "closed")}>
                {tr("View all closed threads")}
              </a>
            ) : null}
          </details>
        ) : null}
      </section>
    </div>
  );
}
