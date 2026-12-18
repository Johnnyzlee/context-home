import { diaryFormAction } from "@/app/(knowledge)/diary/actions";
import { DiaryFormButton } from "@/components/diary-form-button";

export function DiaryMessageForm({ entryId }: { entryId: string }) {
  return (
    <form action={diaryFormAction} className="diary-form diary-message-form">
      <input type="hidden" name="operation" value="create-message" />
      <input name="entryId" type="hidden" value={entryId} />
      <div className="diary-field">
        <label htmlFor={`new-message-${entryId}`}>
          Leave a message to yourself
        </label>
        <textarea
          id={`new-message-${entryId}`}
          maxLength={5_000}
          name="body"
          placeholder="Add a thought, response, or follow-up…"
          required
          rows={3}
        />
      </div>
      <DiaryFormButton className="diary-button diary-button-secondary">
        Post message
      </DiaryFormButton>
    </form>
  );
}
