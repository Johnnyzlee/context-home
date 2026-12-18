import { MessageSquareText, PencilLine, Trash2 } from "lucide-react";

import { diaryFormAction } from "@/app/(knowledge)/diary/actions";
import { DiaryDateField } from "@/components/diary-date-field";
import { DiaryFormButton } from "@/components/diary-form-button";
import { DiaryMessageForm } from "@/components/diary-message-form";
import type { DiaryEntry } from "@/lib/diary";
import { contentLanguage, formatDiaryDate } from "@/lib/diary-format";

type DiaryEntryCardProps = {
  entry: DiaryEntry;
  page: number;
  period?: string;
};

function formatTimestamp(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.valueOf())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function wasEdited(createdAt: string, updatedAt: string) {
  const created = new Date(createdAt).valueOf();
  const updated = new Date(updatedAt).valueOf();
  return (
    Number.isFinite(created) &&
    Number.isFinite(updated) &&
    updated - created > 1_000
  );
}

function ReturnContext({ page, period }: { page: number; period?: string }) {
  return (
    <>
      <input name="returnPage" type="hidden" value={page} />
      {period ? (
        <input name="returnPeriod" type="hidden" value={period} />
      ) : null}
    </>
  );
}

export function DiaryEntryCard({ entry, page, period }: DiaryEntryCardProps) {
  const entryLanguage = contentLanguage(entry.body);
  const entryEdited = wasEdited(entry.createdAt, entry.updatedAt);

  return (
    <article className="knowledge-card diary-entry" id={`entry-${entry.id}`}>
      <header className="diary-entry-header">
        <div>
          <p className="diary-date">{formatDiaryDate(entry.diaryDate)}</p>
          <p className="diary-timestamp">
            Posted {formatTimestamp(entry.createdAt)} HKT
            {entryEdited
              ? ` · Edited ${formatTimestamp(entry.updatedAt)} HKT`
              : ""}
          </p>
        </div>
        <div className="diary-entry-controls">
          <details className="diary-edit-panel">
            <summary>
              <PencilLine aria-hidden="true" /> Edit
            </summary>
            <form
              action={diaryFormAction}
              data-diary-operation="update-entry"
              className="diary-form diary-edit-form"
            >
              <input type="hidden" name="operation" value="update-entry" />
              <input name="id" type="hidden" value={entry.id} />
              <input name="revision" type="hidden" value={entry.revision} />
              <ReturnContext page={page} period={period} />
              <DiaryDateField
                defaultDate={entry.diaryDate}
                id={`edit-date-${entry.id}`}
              />
              <div className="diary-field">
                <label htmlFor={`edit-body-${entry.id}`}>Entry</label>
                <textarea
                  defaultValue={entry.body}
                  id={`edit-body-${entry.id}`}
                  lang={entryLanguage}
                  maxLength={20_000}
                  name="body"
                  required
                  rows={8}
                />
              </div>
              <DiaryFormButton>Save changes</DiaryFormButton>
            </form>
          </details>
          <form action={diaryFormAction} data-diary-operation="delete-entry">
            <input type="hidden" name="operation" value="delete-entry" />
            <input name="id" type="hidden" value={entry.id} />
            <input name="revision" type="hidden" value={entry.revision} />
            <input name="childRevision" type="hidden" value={entry.childRevision} />
            <ReturnContext page={page} period={period} />
            <DiaryFormButton
              className="diary-icon-button diary-danger-button"
              confirmation="Delete this diary entry and all of its messages? This cannot be undone."
            >
              <Trash2 aria-hidden="true" />
              <span className="sr-only">Delete diary entry</span>
            </DiaryFormButton>
          </form>
        </div>
      </header>

      <div className="diary-entry-body" lang={entryLanguage}>
        {entry.body}
      </div>

      <section className="diary-thread" aria-labelledby={`thread-${entry.id}`}>
        <div className="diary-thread-heading">
          <h3 id={`thread-${entry.id}`}>
            <MessageSquareText aria-hidden="true" /> Messages
          </h3>
          <span>{entry.messages.length}</span>
        </div>

        {entry.messages.length > 0 ? (
          <div className="diary-message-list">
            {entry.messages.map((message) => {
              const messageLanguage = contentLanguage(message.body);
              const messageEdited = wasEdited(
                message.createdAt,
                message.updatedAt,
              );

              return (
                <article className="diary-message" key={message.id}>
                  <div className="diary-message-content">
                    <div lang={messageLanguage}>{message.body}</div>
                    <p className="diary-timestamp">
                      {formatTimestamp(message.createdAt)} HKT
                      {messageEdited
                        ? ` · Edited ${formatTimestamp(message.updatedAt)} HKT`
                        : ""}
                    </p>
                  </div>
                  <div className="diary-message-controls">
                    <details className="diary-edit-panel diary-message-edit-panel">
                      <summary>
                        <PencilLine aria-hidden="true" />
                        <span className="sr-only">Edit message</span>
                      </summary>
                      <form
                        action={diaryFormAction}
                        data-diary-operation="update-message"
                        className="diary-form diary-edit-form"
                      >
                        <input
                          type="hidden"
                          name="operation"
                          value="update-message"
                        />
                        <input name="id" type="hidden" value={message.id} />
                        <input name="entryId" type="hidden" value={entry.id} />
                        <input
                          name="revision"
                          type="hidden"
                          value={message.revision}
                        />
                        <ReturnContext page={page} period={period} />
                        <div className="diary-field">
                          <label htmlFor={`edit-message-${message.id}`}>
                            Message
                          </label>
                          <textarea
                            defaultValue={message.body}
                            id={`edit-message-${message.id}`}
                            lang={messageLanguage}
                            maxLength={5_000}
                            name="body"
                            required
                            rows={4}
                          />
                        </div>
                        <DiaryFormButton>Save message</DiaryFormButton>
                      </form>
                    </details>
                    <form
                      action={diaryFormAction}
                      data-diary-operation="delete-message"
                    >
                      <input
                        type="hidden"
                        name="operation"
                        value="delete-message"
                      />
                      <input name="id" type="hidden" value={message.id} />
                      <input
                        name="revision"
                        type="hidden"
                        value={message.revision}
                      />
                      <input name="entryId" type="hidden" value={entry.id} />
                      <ReturnContext page={page} period={period} />
                      <DiaryFormButton
                        className="diary-icon-button diary-danger-button"
                        confirmation="Delete this message? This cannot be undone."
                      >
                        <Trash2 aria-hidden="true" />
                        <span className="sr-only">Delete message</span>
                      </DiaryFormButton>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="diary-thread-empty">No messages yet.</p>
        )}

        <DiaryMessageForm entryId={entry.id} />
      </section>
    </article>
  );
}
