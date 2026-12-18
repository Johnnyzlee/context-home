import { useTranslations } from "@/lib/i18n/server";
import { diaryFormAction } from "@/app/(knowledge)/diary/actions";
import { DiaryDateField } from "@/components/diary-date-field";
import { DiaryFormButton } from "@/components/diary-form-button";

export function DiaryCreateForm({ defaultDate }: { defaultDate: string }) {
  const tr = useTranslations();
  return (
    <form action={diaryFormAction} className="diary-form diary-create-form">
      <input type="hidden" name="operation" value="create-entry" />
      <DiaryDateField defaultDate={defaultDate} id="new-diary-date" />
      <div className="diary-field">
        <label htmlFor="new-diary-body">{tr("Entry")}</label>
        <textarea
          id="new-diary-body"
          maxLength={20_000}
          name="body"
          placeholder={tr("Write a private note to yourself…")}
          required
          rows={9}
        />
        <span className="diary-field-help">{tr("Plain text · up to 20,000 characters")}</span>
      </div>
      <DiaryFormButton>{tr("Save entry")}</DiaryFormButton>
    </form>
  );
}
