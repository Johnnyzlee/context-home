"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useState } from "react";

import { formatDiaryDate } from "@/lib/diary-format";

type DiaryDateFieldProps = {
  defaultDate: string;
  id: string;
  label?: string;
};

export function DiaryDateField({ defaultDate, id, label }: DiaryDateFieldProps) {
  const tr = useTranslations();
  const [date, setDate] = useState(defaultDate);

  return (
    <div className="diary-field diary-date-field">
      <div className="diary-label-row">
        <label htmlFor={id}>{label ?? tr("Diary date")}</label>
        <span aria-live="polite">{date ? formatDiaryDate(date, tr.locale) : tr("Choose a date")}</span>
      </div>
      <input
        id={id}
        name="diaryDate"
        type="date"
        value={date}
        onChange={(event) => setDate(event.target.value)}
        onInput={(event) => setDate(event.currentTarget.value)}
        required
      />
    </div>
  );
}
