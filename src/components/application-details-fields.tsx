import { Check } from "lucide-react";
import { planningLanguage } from "@/lib/planning-language";
import styles from "./pipeline-group.module.css";

type Details = { organization: string; role: string; track: string; location?: string };
export function ApplicationDetailsFields({ details, passed = false }: { details?: Details; passed?: boolean }) {
  return (
    <>
      <fieldset className={styles.group}>
        <legend>Pipeline group</legend>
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
                {value ? "Passed" : "Active"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="diary-field">
        Organization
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
        Role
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
        Track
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
        Location (optional)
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
