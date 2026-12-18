import { useTranslations } from "@/lib/i18n/server";
import { Check } from "lucide-react";
import { planningLanguage } from "@/lib/planning-language";
import styles from "./pipeline-group.module.css";

type Details = { organization: string; role: string; track: string; location?: string };
export function ApplicationDetailsFields({
  details,
  passed = false,
}: {
  details?: Details;
  passed?: boolean;
}) {
  const tr = useTranslations();
  return (
    <>
      <fieldset className={styles.group}>
        <legend>{tr("Pipeline group")}</legend>
        <div className={styles.choices}>
          {[false, true].map((value) => (
            <label key={String(value)}>
              <input
                type="radio"
                name="passed"
                value={String(value)}
                defaultChecked={passed === value}
                required
              />
              <span>
                <Check aria-hidden="true" size={16} strokeWidth={2.5} />
                {value ? tr("Passed") : tr("Active")}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="diary-field">
        {tr("Organization")}
        <input
          type="text"
          name="organization"
          maxLength={300}
          required
          lang={planningLanguage(details?.organization ?? "")}
          defaultValue={details?.organization ?? ""}
        />
      </label>
      <label className="diary-field">
        {tr("Role")}
        <input
          type="text"
          name="role"
          maxLength={300}
          required
          lang={planningLanguage(details?.role ?? "")}
          defaultValue={details?.role ?? ""}
        />
      </label>
      <label className="diary-field">
        {tr("Track")}
        <input
          type="text"
          name="track"
          maxLength={300}
          required
          lang={planningLanguage(details?.track ?? "")}
          defaultValue={details?.track ?? ""}
        />
      </label>
      <label className="diary-field">
        {tr("Location (optional)")}
        <input
          type="text"
          name="location"
          maxLength={300}
          lang={planningLanguage(details?.location ?? "")}
          defaultValue={details?.location ?? ""}
        />
      </label>
    </>
  );
}
