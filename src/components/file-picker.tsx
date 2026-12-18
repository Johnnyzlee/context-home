"use client";
import { useTranslations } from "@/lib/i18n/client";

export function FilePicker() {
  const tr = useTranslations();
  return (
    <input
      name="file"
      type="file"
      required
      accept=".pdf,.txt,.jpg,.jpeg,.png"
      aria-label={tr("Choose a file")}
      onChange={({ currentTarget: input }) => {
        const file = input.files?.[0];
        input.setCustomValidity(
          file && (file.size > 3 * 1024 * 1024 || file.size === 0)
            ? tr("Choose a nonempty file up to 3 MiB.")
            : "",
        );
        input.reportValidity();
      }}
    />
  );
}
