export function isIsoCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function formatDiaryDate(value: string, locale = "en-US") {
  if (!isIsoCalendarDate(value)) {
    return value;
  }

  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
  }).format(new Date(`${value}T00:00:00Z`));

  return `${value}, ${weekday}`;
}

export function contentLanguage(value: string) {
  if (/[\uac00-\ud7af]/u.test(value)) {
    return "ko";
  }

  if (/[\u3040-\u30ff]/u.test(value)) {
    return "ja";
  }

  return /[\u3400-\u9fff]/u.test(value) ? "zh-CN" : undefined;
}
