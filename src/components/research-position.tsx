import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { PositionMarkdown } from "@/components/position-markdown";
import { positionStatuses, positionTracks, quantLang } from "@/lib/quant-format";
import type { ResearchPosition } from "@/lib/company-research-store";
import { QuantDialog, QuantSubmit } from "@/components/quant-controls";
import { QuantLink, QuantText, type ResearchActions } from "@/components/quant-ui";

type Context = { actions: ResearchActions; companyId: string; back: string };
function PositionEditor({
  actions,
  back,
  companyId,
  position: p,
}: Context & { position?: ResearchPosition }) {
  const tr = useTranslations();
  const label = p ? tr("Edit position") : tr("Add position");
  return (
    <QuantDialog label={label} trigger={label}>
      <form className="diary-form quant-form" action={actions.formAction}>
        <h2>{label}</h2>
        <input type="hidden" name="operation" value="save-position" />
        <input type="hidden" name="company_id" value={companyId} />
        <input type="hidden" name="back" value={back} />
        {p && (
          <>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="revision" value={p.revision} />
          </>
        )}
        <label className="diary-field">
          <span>{tr("Position title *")}</span>
          <input name="title" required maxLength={180} defaultValue={p?.title} />
        </label>
        <div className="quant-form-grid">
          <label className="diary-field">
            <span>{tr("Job type *")}</span>
            <select required name="track" defaultValue={p?.track || ""}>
              <option value="">{tr("Select job type")}</option>
              {Object.entries(positionTracks).map(([key, name]) => (
                <option key={key} value={key}>
                  {tr(name)}
                </option>
              ))}
            </select>
          </label>
          <label className="diary-field">
            <span>{tr("Start year")}</span>
            <input
              name="start_year"
              type="number"
              min="1900"
              max="2100"
              placeholder={tr("Leave blank if unknown")}
              defaultValue={p?.start_year ?? ""}
            />
          </label>
          <label className="diary-field">
            <span>{tr("Locations (comma-separated)")}</span>
            <input name="locations" maxLength={2020} defaultValue={p?.locations.join(", ")} />
          </label>
          <label className="diary-field">
            <span>{tr("Listing status")}</span>
            <select name="status" defaultValue={p?.status || "check"}>
              {Object.entries(positionStatuses).map(([key, name]) => (
                <option key={key} value={key}>
                  {tr(name)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="diary-field">
          <span>{tr("Requirements and dates")}</span>
          <textarea
            placeholder={tr("Summarize the duration and main requirements in one or two sentences.")}
            name="eligibility"
            rows={2}
            maxLength={500}
            dir="auto"
            defaultValue={p?.eligibility}
          />
        </label>
        <label className="diary-field">
          <span>{tr("Responsibilities")}</span>
          <textarea
            name="notes"
            rows={10}
            maxLength={10000}
            dir="auto"
            defaultValue={p?.notes}
            placeholder={tr("Describe the tasks and what the team uses the results for.")}
          />
        </label>
        <label className="diary-field">
          <span>{tr("About this role")}</span>
          <textarea
            name="about"
            rows={10}
            maxLength={10000}
            dir="auto"
            defaultValue={p?.about}
            placeholder={tr(
              "Add team background, past projects or interview details. Use Markdown for headings and links.",
            )}
          />
        </label>
        <label className="diary-field">
          <span>{tr("Application URL")}</span>
          <input type="url" name="apply_url" maxLength={2000} defaultValue={p?.apply_url} />
        </label>
        <label className="diary-field">
          <span>{tr("How to apply")}</span>
          <textarea
            name="apply_method"
            rows={2}
            maxLength={500}
            dir="auto"
            defaultValue={p?.apply_method}
            placeholder={tr(
              "Include the email address and subject or a link such as [Apply online](https://…).",
            )}
          />
        </label>
        <div className="quant-form-grid">
          <label className="diary-field">
            <span>{tr("Source URL")}</span>
            <input type="url" name="source_url" maxLength={2000} defaultValue={p?.source_url} />
          </label>
          <label className="diary-field">
            <span>{tr("Last checked")}</span>
            <input
              type="date"
              name="checked_on"
              min="1900-01-01"
              max="2100-12-31"
              defaultValue={p?.checked_on ?? ""}
            />
          </label>
        </div>
        <QuantSubmit action={actions.submitAction} label={tr("Save position")} />
      </form>
    </QuantDialog>
  );
}

export function PositionRow({
  position: p,
  context,
  href,
}: {
  position: ResearchPosition;
  context?: Context;
  href?: string;
}) {
  const tr = useTranslations();
  const inactive = p.status === "closed" || p.status === "watch";
  const separateSource =
    p.source_url &&
    p.source_url !== p.apply_url &&
    ![p.notes, p.about, p.apply_method].some((text) => text?.includes(`(${p.source_url})`));
  return (
    <article id={`position-${p.id}`} className="position-row">
      <div className="position-grid">
        <h3 lang={quantLang(p.title)}>{href ? <a href={href}>{p.title}</a> : p.title}</h3>
        {p.apply_url && (!inactive || !p.apply_method) && (
          <div className="position-apply">
            <QuantLink href={p.apply_url} label={inactive ? tr("Listing") : tr("Apply")} />
          </div>
        )}
        <div className="position-meta">
          {p.locations.length > 0 && (
            <span className="position-place">
              <QuantText value={p.locations.join(" · ")} />
            </span>
          )}
          <span className="position-track">
            {p.start_year ? `${p.start_year} · ` : ""}
            {tr(positionTracks[p.track])}
          </span>
          {p.status !== "listed" && <span className="position-status">{tr(positionStatuses[p.status])}</span>}
        </div>
      </div>
      {p.eligibility && (
        <p className="position-criteria">
          <QuantText value={p.eligibility} />
        </p>
      )}
      {p.apply_method && (
        <div id={`instructions-${p.id}`} className="position-method">
          <strong>
            {p.status === "closed"
              ? tr("Listing")
              : p.status === "watch"
                ? tr("Availability")
                : tr("How to apply")}
          </strong>
          <PositionMarkdown value={p.apply_method} />
        </div>
      )}
      {p.notes?.trim() && (
        <details className="position-responsibilities">
          <summary>{tr("Responsibilities")}</summary>
          <PositionMarkdown value={p.notes} />
        </details>
      )}
      {p.about?.trim() && (
        <details className="position-responsibilities">
          <summary>{tr("About this role")}</summary>
          <PositionMarkdown value={p.about} />
        </details>
      )}
      <div className="position-footer">
        {(separateSource || (context && p.checked_on)) && (
          <div className="quant-links">
            {separateSource && <QuantLink href={p.source_url} label={tr("Source")} />}
            {context && p.checked_on && (
              <span>
                {tr("Checked")} <time dateTime={p.checked_on}>{p.checked_on}</time>
              </span>
            )}
          </div>
        )}
        {context && (
          <div className="quant-actions">
            <PositionEditor {...context} position={p} />
            <form action={context.actions.formAction}>
              <input type="hidden" name="operation" value="delete-position" />
              <input type="hidden" name="company_id" value={context.companyId} />
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="revision" value={p.revision} />
              <input type="hidden" name="back" value={context.back} />
              <QuantSubmit action={context.actions.submitAction} label={tr("Delete position")} confirm />
            </form>
          </div>
        )}
      </div>
    </article>
  );
}

export function CompanyPositions({ positions, ...context }: Context & { positions: ResearchPosition[] }) {
  const tr = useTranslations();
  return (
    <section id="positions" className="position-group">
      <div className="position-heading">
        <h2>
          {tr("Positions (")}
          {positions.length})
        </h2>
        <PositionEditor {...context} />
      </div>
      {positions.map((p) => (
        <PositionRow key={p.id} position={p} context={context} />
      ))}
      {!positions.length && <p className="quant-help">{tr("No positions recorded yet.")}</p>}
    </section>
  );
}
