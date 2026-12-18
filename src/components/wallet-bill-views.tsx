import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { billYears, billStatusLabels } from "@/lib/wallet-bill-view";
export type BillQuery = Record<string, string | string[] | undefined>;
export const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;
export const multiple = (value: string | string[] | undefined) => [
  ...new Set(value ? (Array.isArray(value) ? value : [value]) : []),
];
export function billFilterQuery(params: BillQuery) {
  const statuses = multiple(params.status ?? (single(params.filter) === "paid" ? "paid" : undefined)).filter(
    (status) => status !== "all",
  );
  return { statuses, cardIds: multiple(params.card), months: multiple(params.month) };
}
export function billFilterUrl(base: string, filters: ReturnType<typeof billFilterQuery>) {
  const q = new URLSearchParams({ view: "bills" });
  filters.statuses.forEach((status) => q.append("status", status));
  filters.cardIds.forEach((id) => q.append("card", id));
  filters.months.forEach((month) => q.append("month", month));
  return `${base}?${q}`;
}
export function MonthSelectors({ month, editor = false }: { month: string; editor?: boolean }) {
  const tr = useTranslations();
  return (
    <>
      <label className="diary-field">
        <span>{editor ? tr("Bill year") : tr("Year")}</span>
        <select
          name={editor ? "bill_year" : "year"}
          defaultValue={month.slice(0, 4)}
          aria-describedby={editor ? "bill-month-help card-error-bill_month" : undefined}
        >
          {billYears(month).map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>
      <label className="diary-field">
        <span>{editor ? tr("Bill month") : tr("Month")}</span>
        <select
          name={editor ? "bill_month_number" : "month"}
          defaultValue={month.slice(5)}
          aria-describedby={editor ? "bill-month-help card-error-bill_month" : undefined}
        >
          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function MonthPicker({ base, month, q }: { base: string; month: string; q?: string }) {
  const tr = useTranslations();
  return (
    <form action={base} method="get" className="cards-month-picker">
      <MonthSelectors month={month} />
      {q !== undefined ? (
        <label className="diary-field cards-search-field">
          <span>{tr("Search credit accounts")}</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={200}
            placeholder={tr("Name, bank or last four digits")}
          />
        </label>
      ) : null}
      <button className="diary-button diary-button-secondary">{tr("Show month")}</button>
    </form>
  );
}
export function BillSearchFilters({
  base,
  filters,
  options,
  scoped = false,
}: {
  base: string;
  filters: ReturnType<typeof billFilterQuery>;
  options: { cards: { id: string; name: string }[]; months: string[] };
  scoped?: boolean;
}) {
  const tr = useTranslations();
  return (
    <form action={base} method="get" className="cards-bill-filters">
      <input type="hidden" name="view" value="bills" />
      <details className="cards-filter-picker">
        <summary>
          {tr("Status ·")} {filters.statuses.length || tr("All")}
        </summary>
        <fieldset>
          <legend>{tr("Select statuses")}</legend>
          {Object.entries(billStatusLabels).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                name="status"
                value={key}
                defaultChecked={filters.statuses.includes(key)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </details>
      {!scoped ? (
        <details className="cards-filter-picker">
          <summary>
            {tr("Credit accounts ·")} {filters.cardIds.length || tr("All")}
          </summary>
          <fieldset>
            <legend>{tr("Select credit accounts")}</legend>
            {options.cards.map((card) => (
              <label key={card.id}>
                <input
                  type="checkbox"
                  name="card"
                  value={card.id}
                  defaultChecked={filters.cardIds.includes(card.id)}
                />
                {card.name}
              </label>
            ))}
          </fieldset>
        </details>
      ) : null}
      <details className="cards-filter-picker">
        <summary>
          {tr("Months ·")} {filters.months.length || tr("All")}
        </summary>
        <fieldset>
          <legend>{tr("Select bill months")}</legend>
          {options.months.map((month) => (
            <label key={month}>
              <input
                type="checkbox"
                name="month"
                value={month}
                defaultChecked={filters.months.includes(month)}
              />
              {month}
            </label>
          ))}
          {!options.months.length ? <p>{tr("No recorded months.")}</p> : null}
        </fieldset>
      </details>
      <button className="diary-button diary-button-secondary">{tr("Apply filters")}</button>
      <a className="text-link" href={`${base}?view=bills`}>
        {tr("Clear filters")}
      </a>
      <p className="diary-field-help cards-wide">
        {tr("No selection in a filter means all. Automatic status does not confirm a payment.")}
      </p>
    </form>
  );
}
