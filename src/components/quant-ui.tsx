import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { quantFormAction, submitQuantAction } from "@/app/(knowledge)/career/quant/actions";
import { QuantDialog, QuantSubmit } from "@/components/quant-controls";
import {
  quantFields,
  quantKinds,
  quantLang,
  quantTopics,
  quantUrl,
  QUANT_ROOT,
  type QuantField,
} from "@/lib/quant-format";
import type { QuantCompany, QuantMaterial } from "@/lib/quant";

export type ResearchActions = {
  formAction: (data: FormData) => Promise<void>;
  submitAction: (data: FormData) => Promise<{ location?: string; error?: string }>;
};
const defaultActions: ResearchActions = {
  formAction: quantFormAction,
  submitAction: submitQuantAction,
};

export function QuantText({ value }: { value: string }) {
  return (
    <span className="quant-text" lang={quantLang(value)} dir="auto">
      {value || "—"}
    </span>
  );
}
export function QuantLink({ href, label }: { href: string; label: string }) {
  return quantUrl(href) ? (
    <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
      {label} ↗
    </a>
  ) : null;
}
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}
function Input({
  name,
  label,
  value = "",
  required = false,
  max = 200,
  type = "text",
  help,
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  max?: number;
  type?: string;
  help?: string;
}) {
  return (
    <label className="diary-field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <input name={name} type={type} defaultValue={value} required={required} maxLength={max} />
      {help ? <small className="diary-field-help">{help}</small> : null}
    </label>
  );
}
function Textarea({
  name,
  label,
  value = "",
  max = 4000,
  required = false,
}: {
  name: string;
  label: string;
  value?: string;
  max?: number;
  required?: boolean;
}) {
  return (
    <label className="diary-field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <textarea
        name={name}
        defaultValue={value}
        maxLength={max}
        required={required}
        rows={4}
        lang={quantLang(value)}
        dir="auto"
      />
    </label>
  );
}
export function CompanyForm({
  company,
  back = QUANT_ROOT,
  actions = defaultActions,
}: {
  company?: QuantCompany;
  back?: string;
  actions?: ResearchActions;
}) {
  const tr = useTranslations();
  return (
    <form action={actions.formAction} className="diary-form quant-form">
      <h2>{company ? tr("Edit company") : tr("Add company")}</h2>
      <p className="diary-field-help">
        {tr("Only the company name is required. Other fields can stay empty.")}
      </p>
      <Hidden name="operation" value="save-company" />
      <Hidden name="back" value={back} />
      {company ? (
        <>
          <Hidden name="id" value={company.id} />
          <Hidden name="revision" value={company.revision} />
        </>
      ) : null}
      <Input name="name" label={tr("Company name")} value={company?.name} required max={160} />
      <div className="quant-form-grid">
        <Input
          name="locations"
          label={tr("Location")}
          value={company?.locations.join(", ")}
          max={2020}
          help={tr("Separate locations with commas.")}
        />
        <Input
          name="roles"
          label={tr("Roles")}
          value={company?.roles.join(", ")}
          max={2020}
          help={tr("Separate roles with commas.")}
        />
        <Input name="website" label={tr("Website")} value={company?.website} type="url" max={2000} />
        <Input
          name="careers_url"
          label={tr("Careers page")}
          value={company?.careers_url}
          type="url"
          max={2000}
        />
      </div>
      <Textarea name="summary" label={tr("Company background")} value={company?.summary} max={10000} />
      <QuantSubmit action={actions.submitAction} label={company ? tr("Save company") : tr("Add company")} />
    </form>
  );
}
export function QuantCell({
  company,
  field,
  back = QUANT_ROOT,
  actions = defaultActions,
}: {
  company: QuantCompany;
  field: QuantField;
  back?: string;
  actions?: ResearchActions;
}) {
  const tr = useTranslations();
  const label = tr(quantFields[field]);
  return (
    <QuantDialog
      label={tr.zh ? "编辑" + label : `Edit ${label}`}
      cell
      trigger={<QuantText value={company[field]} />}
    >
      <form action={actions.formAction} className="diary-form quant-form">
        <h2>{label}</h2>
        <p lang={quantLang(company.name)}>{company.name}</p>
        <Hidden name="operation" value="update-field" />
        <Hidden name="id" value={company.id} />
        <Hidden name="revision" value={company.revision} />
        <Hidden name="field" value={field} />
        <Hidden name="back" value={back} />
        <Hidden name="context" value="detail" />
        <Textarea name="value" label={label} value={company[field]} />
        <p className="diary-field-help">
          {tr("Free text. Use separate lines for details or dated records.")}
        </p>
        <QuantSubmit action={actions.submitAction} />
      </form>
    </QuantDialog>
  );
}
export function MaterialForm({
  companyId,
  material,
  back = QUANT_ROOT,
  actions = defaultActions,
}: {
  companyId: string;
  material?: QuantMaterial;
  back?: string;
  actions?: ResearchActions;
}) {
  const tr = useTranslations();
  return (
    <form action={actions.formAction} className="diary-form quant-form">
      <h2>{material ? tr("Edit material") : tr("Capture material")}</h2>
      <Hidden name="operation" value="save-material" />
      <Hidden name="company_id" value={companyId} />
      <Hidden name="back" value={back} />
      {material ? (
        <>
          <Hidden name="id" value={material.id} />
          <Hidden name="revision" value={material.revision} />
        </>
      ) : null}
      <Input name="title" label={tr("Title")} value={material?.title} required max={160} />
      <div className="quant-form-grid">
        <label className="diary-field">
          <span>{tr("Type of source")}</span>
          <select name="kind" defaultValue={material?.kind || "unsorted"}>
            {Object.entries(quantKinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="diary-field">
          <span>{tr("Topic")}</span>
          <select name="topic" defaultValue={material?.topic || "general"}>
            {Object.entries(quantTopics).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Textarea name="body" label={tr("Material / note")} value={material?.body} max={20000} required />
      <Input name="source_url" label={tr("Source URL")} type="url" value={material?.source_url} max={2000} />
      <Input
        name="source_context"
        label={tr("Source / context")}
        value={material?.source_context}
        max={300}
      />
      <Input
        name="source_date"
        label={tr("Source date (optional)")}
        type="date"
        value={material?.source_date || ""}
      />
      <p className="diary-field-help">
        {tr("Leave an unknown source date empty. The collection time is recorded separately.")}
      </p>
      <QuantSubmit
        action={actions.submitAction}
        label={material ? tr("Save material") : tr("Add material")}
      />
    </form>
  );
}
export function QuantDelete({
  company,
  material,
  back = QUANT_ROOT,
  actions = defaultActions,
}: {
  company: QuantCompany;
  material?: QuantMaterial;
  back?: string;
  actions?: ResearchActions;
}) {
  const tr = useTranslations();
  return (
    <form action={actions.formAction}>
      <Hidden name="operation" value={material ? "delete-material" : "delete-company"} />
      <Hidden name="id" value={material?.id || company.id} />
      <Hidden name="company_id" value={company.id} />
      <Hidden name="revision" value={material?.revision || company.revision} />
      <Hidden name="back" value={back} />
      <QuantSubmit
        action={actions.submitAction}
        label={material ? tr("Delete material") : tr("Delete company")}
        confirm
      />
    </form>
  );
}
export function QuantUnavailable() {
  const tr = useTranslations();
  return (
    <section className="knowledge-card">
      <h2>{tr("Company research is unavailable")}</h2>
      <p>{tr("Storage could not be reached. Please try again later.")}</p>
    </section>
  );
}
export function QuantErrorNotice({ code }: { code?: string }) {
  const tr = useTranslations();
  return code ? (
    <p className="diary-inline-error" role="alert">
      {tr("The change could not be saved. Check the fields or refresh a stale record before trying again.")}
    </p>
  ) : null;
}
export function QuantPagination({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (n: number) => string;
}) {
  const tr = useTranslations();
  return pages > 1 ? (
    <nav className="quant-pagination" aria-label={tr("Pagination")}>
      {page > 1 ? <a href={href(page - 1)}>{tr("← Previous")}</a> : <span />}
      <span>
        {tr("Page")} {page} {tr("of")} {pages}
      </span>
      {page < pages ? <a href={href(page + 1)}>{tr("Next →")}</a> : <span />}
    </nav>
  ) : null;
}
