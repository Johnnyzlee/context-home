import { useTranslations } from "@/lib/i18n/server";
import { billingCycleDates, hasBillingCycle, dueCycleDate, hasDueCycle } from "@/lib/wallet-billing-cycle";
import "server-only";
import { MonthSelectors } from "@/components/wallet-bill-views";
import { billStatusLabels, previousBillMonth } from "@/lib/wallet-bill-view";
import { dateKeyInHongKong } from "@/lib/calendar";
import { benefitFormAction } from "@/app/(knowledge)/wallet/benefits/actions";
import { AlarmClock, ClipboardList, CircleCheck, ChevronDown, ArrowUpRight } from "lucide-react";
import {
  benefitCountdown,
  benefitViews,
  benefitWindowDays,
  type BenefitView,
} from "@/lib/wallet-benefit-format";
import type { getBenefitAccounts } from "@/lib/wallet-benefits";
import { cardFormAction } from "@/app/(knowledge)/wallet/cards/actions";
import type { ReactNode } from "react";
import { CardSubmit } from "@/components/wallet-card-controls";
import {
  cardTypes,
  cardRegions,
  repaymentAccess,
  validityLabels,
  registrationLabels,
  cardMoney,
  billProgress,
  benefitState,
} from "@/lib/wallet-card-format";
import type { WalletCard, CardBill, CardBenefit, getCardBenefits, CardRepayment } from "@/lib/wallet-cards";
import { quantLang } from "@/lib/quant-format";
export const CARDS = "/wallet/cards";
export const BENEFITS = "/wallet/benefits";
export function CardText({ value }: { value: string | null | undefined }) {
  const tr = useTranslations();
  return (
    <span lang={quantLang(value || "")} dir="auto" className="cards-text">
      {value || tr("Not recorded")}
    </span>
  );
}
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}
function FieldError({ name }: { name: string }) {
  return (
    <small id={`card-error-${name}`} data-card-field-error={name} className="diary-inline-error" hidden />
  );
}
function Field({
  name,
  label,
  value,
  required = false,
  type = "text",
  max = 160,
  children,
}: {
  name: string;
  label: string;
  value?: string | number | null;
  required?: boolean;
  type?: string;
  max?: number;
  children?: ReactNode;
}) {
  return (
    <label className="diary-field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <input
        name={name}
        aria-describedby={`card-error-${name}${name === "bill_month" ? " bill-month-help" : ""}`}
        placeholder={name === "bill_month" ? "2026-11" : undefined}
        type={type}
        inputMode={
          ["period_start_day", "period_end_day", "usual_statement_day"].includes(name) ? "numeric" : undefined
        }
        pattern={
          ["period_start_day", "period_end_day", "usual_statement_day"].includes(name)
            ? "([1-9]|[12][0-9]|3[01])"
            : undefined
        }
        maxLength={max}
        defaultValue={value ?? ""}
        required={required}
        {...(type === "date"
          ? { min: "1900-01-01", max: "2100-12-31" }
          : type === "month"
            ? { min: "1900-01", max: "2100-12" }
            : {})}
      />
      {children}
      <FieldError name={name} />
    </label>
  );
}
function Textarea({
  name,
  label,
  value,
  max = 5000,
  links = false,
}: {
  name: string;
  label: string;
  value?: string;
  max?: number;
  links?: boolean;
}) {
  const tr = useTranslations();
  return (
    <label className="diary-field cards-wide">
      <span>{label}</span>
      <textarea
        name={name}
        aria-describedby={`card-error-${name}`}
        defaultValue={value ?? ""}
        maxLength={max}
        rows={4}
      />
      <FieldError name={name} />
      {links ? (
        <small>
          {tr(
            "Optional named links: [Statement email](https://example.com/email). Use the same format for a repayment confirmation.",
          )}
        </small>
      ) : null}
    </label>
  );
}
function Select({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: Record<string, string>;
}) {
  const tr = useTranslations();
  return (
    <label className="diary-field">
      <span>{label}</span>
      <select name={name} defaultValue={value ?? ""}>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {tr(text)}
          </option>
        ))}
      </select>
    </label>
  );
}
function Currency({
  value,
  required = false,
  readOnly = false,
}: {
  value?: string | null;
  required?: boolean;
  readOnly?: boolean;
}) {
  const tr = useTranslations();
  return (
    <label className="diary-field">
      <span>
        {tr("Currency")}
        {required ? " *" : ""}
      </span>
      <input
        name="currency"
        aria-describedby="card-error-currency"
        maxLength={3}
        defaultValue={value ?? ""}
        placeholder={tr("e.g. HKD")}
        pattern="[A-Za-z]{3}"
        required={required}
        readOnly={readOnly}
        list="card-currencies"
      />
      <FieldError name="currency" />
      <datalist id="card-currencies">
        {Intl.supportedValuesOf("currency").map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </label>
  );
}
function Amount({
  value,
  label,
  required = false,
}: {
  value?: string | null;
  label?: string;
  required?: boolean;
}) {
  const tr = useTranslations();
  return (
    <label className="diary-field">
      <span>
        {label ?? tr("Amount due")}
        {required ? " *" : ""}
      </span>
      <input
        name="amount"
        aria-describedby="card-error-amount"
        type="text"
        inputMode="decimal"
        maxLength={15}
        pattern="[0-9]{1,10}([.][0-9]{1,4})?"
        defaultValue={value ?? ""}
        required={required}
      />
      <FieldError name="amount" />
    </label>
  );
}
function Identity({ record }: { record?: { id: string; revision: number } }) {
  return record ? (
    <>
      <Hidden name="id" value={record.id} />
      <Hidden name="revision" value={record.revision} />
    </>
  ) : null;
}
function Parent({ card, bill }: { card: WalletCard; bill?: CardBill }) {
  return (
    <>
      <Hidden name="card_id" value={card.id} />
      <Hidden name="card_revision" value={card.revision} />
      {bill ? (
        <>
          <Hidden name="bill_id" value={bill.id} />
          <Hidden name="bill_revision" value={bill.revision} />
        </>
      ) : null}
    </>
  );
}
export function CardsUnavailable() {
  const tr = useTranslations();
  return (
    <section className="knowledge-card wallet-empty">
      <h2>{tr("Credit is unavailable")}</h2>
      <p>{tr("Storage could not be reached. Please try again later.")}</p>
    </section>
  );
}
export function CardForm({ record }: { record?: WalletCard }) {
  const tr = useTranslations();
  return (
    <form action={cardFormAction} className="wallet-form cards-form">
      <Hidden name="operation" value="save-card" />
      <Identity record={record} />
      <p className="diary-field-help cards-wide">
        {tr(
          "Use an account name and optional card suffix. Do not enter a full card number, security code, PIN or banking password.",
        )}
      </p>
      <Field name="name" label={tr("Credit account name")} value={record?.name} required />
      <Field name="issuer" label={tr("Bank / Issuer")} value={record?.issuer} />
      <Select name="region" label={tr("Region")} value={record?.region} options={cardRegions} />
      <Select name="card_type" label={tr("Account type")} value={record?.card_type} options={cardTypes} />
      <label className="diary-field">
        <span>{tr("Last four digits")}</span>
        <input
          name="last_four"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          defaultValue={record?.last_four ?? ""}
          autoComplete="off"
        />
      </label>
      <Currency value={record?.currency} />
      <h2 className="cards-wide">{tr("Monthly billing cycle")}</h2>
      <p className="diary-field-help cards-wide">
        {tr(
          "Bill month is the month the spending period starts. Complete all five cycle fields to fill new bill dates automatically. Leave the cycle empty if unknown. Days beyond the end of a month use the last day of that month.",
        )}
      </p>
      <Field
        name="period_start_day"
        label={tr("Spending starts on day (1–31)")}
        value={record?.period_start_day?.toString()}
        max={2}
      />
      <Field
        name="period_end_day"
        label={tr("Spending ends on day (1–31)")}
        value={record?.period_end_day?.toString()}
        max={2}
      />
      <Select
        name="period_end_month_offset"
        label={tr("Spending ends in")}
        value={record?.period_end_month_offset?.toString() ?? ""}
        options={{ "": tr("Not recorded"), "0": tr("Bill month"), "1": tr("Following month") }}
      />
      <Field
        name="usual_statement_day"
        label={tr("Statement issued on day (1–31)")}
        value={record?.usual_statement_day?.toString()}
        max={2}
      />
      <Select
        name="statement_month_offset"
        label={tr("Statement issued in")}
        value={record?.statement_month_offset?.toString() ?? ""}
        options={{
          "": tr("Not recorded"),
          "0": tr("Bill month"),
          "1": tr("Following month"),
          "2": tr("Two months after bill month"),
        }}
      />
      <p className="diary-field-help cards-wide">
        {tr(
          "The spending end must not precede its start, and the statement must not precede the spending end. Saved bills keep their dates when these rules change.",
        )}
      </p>
      <label className="diary-field">
        <span>{tr("Payment due on day (1–31)")}</span>
        <input
          name="usual_due_day"
          inputMode="numeric"
          pattern="([1-9]|[12][0-9]|3[01])"
          maxLength={2}
          defaultValue={record?.usual_due_day ?? ""}
        />
        <small>
          {tr(
            "Choose a due month below to use this day automatically. Without a month, this is a reference only.",
          )}
        </small>
      </label>
      <Select
        name="due_month_offset"
        label={tr("Payment due in")}
        value={record?.due_month_offset?.toString() ?? ""}
        options={{
          "": tr("Not recorded"),
          "0": tr("Bill month"),
          "1": tr("Following month"),
          "2": tr("Two months after bill month"),
        }}
      />
      <Select
        name="status"
        label={tr("Account status")}
        value={record?.status ?? "active"}
        options={{ active: tr("Active"), inactive: tr("Inactive") }}
      />
      <h2 className="cards-wide">{tr("Repayment access")}</h2>
      <Select
        name="access_type"
        label={tr("Access type")}
        value={record?.access_type}
        options={repaymentAccess}
      />
      <Field
        name="access_value"
        label={tr("Website URL / App name / Other access")}
        value={record?.access_value}
        max={2000}
      />
      <Textarea
        name="access_notes"
        label={tr("Repayment instructions")}
        value={record?.access_notes}
        max={2000}
      />
      <Textarea name="notes" label={tr("Notes")} value={record?.notes} />
      <div className="wallet-actions cards-wide">
        <CardSubmit kind="card" />
        <a className="text-link" href={record ? `${CARDS}/${record.id}` : CARDS}>
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
export function BillForm({ card, record }: { card: WalletCard; record?: CardBill }) {
  const tr = useTranslations();
  const month = record?.bill_month ?? previousBillMonth(dateKeyInHongKong(new Date()));
  const automatic = !record && hasBillingCycle(card);
  const dates = automatic ? billingCycleDates(month, card) : record;
  const automaticDue = !record && hasDueCycle(card);
  return (
    <form action={cardFormAction} className="wallet-form cards-form" noValidate>
      <Hidden name="operation" value="save-bill" />
      <Parent card={card} />
      <Identity record={record} />
      <p className="diary-field-help cards-wide">
        {tr(
          "Bill month is the month the spending period starts, not the statement issue month. Leave unknown details empty.",
        )}
      </p>
      <MonthSelectors editor month={month} />
      <div className="cards-wide">
        <small id="bill-month-help">
          {tr(
            "Example: spending from September 11 to October 10 belongs to September, even if the statement is issued in October. New bills default to the previous calendar month; adjust it to match the spending period.",
          )}
        </small>
        <FieldError name="bill_month" />
      </div>
      {hasBillingCycle(card) ? (
        <>
          <Select
            name="date_mode"
            label={tr("Statement dates")}
            value={automatic ? "cycle" : "manual"}
            options={{ cycle: tr("Use account billing cycle"), manual: tr("Enter dates manually") }}
          />
          {(
            [
              "period_start_day",
              "period_end_day",
              "period_end_month_offset",
              "usual_statement_day",
              "statement_month_offset",
            ] as const
          ).map((name) => (
            <Hidden key={name} name={`cycle_${name}`} value={card[name]!} />
          ))}
          <p className="diary-field-help">
            {tr(
              "Cycle dates update when you change the bill month. Choose manual dates for a statement exception.",
            )}
          </p>
        </>
      ) : (
        <p className="diary-field-help cards-wide">
          {tr("Set the monthly billing cycle in")}{" "}
          <a className="text-link" href={`${CARDS}/${card.id}/edit`}>
            {tr("account settings")}
          </a>{" "}
          {tr("to fill these dates automatically.")}
        </p>
      )}
      <Field name="issued_on" label={tr("Statement issue date")} type="date" value={dates?.issued_on} />
      <Field
        name="period_starts_on"
        label={tr("Spending period starts")}
        type="date"
        value={dates?.period_starts_on}
      />
      <Field
        name="period_ends_on"
        label={tr("Spending period ends")}
        type="date"
        value={dates?.period_ends_on}
      />
      {hasDueCycle(card) ? (
        <>
          <Select
            name="due_date_mode"
            label={tr("Payment deadline")}
            value={automaticDue ? "cycle" : "manual"}
            options={{ cycle: tr("Use account due-date rule"), manual: tr("Enter date manually") }}
          />
          <Hidden name="cycle_usual_due_day" value={card.usual_due_day!} />
          <Hidden name="cycle_due_month_offset" value={card.due_month_offset!} />
          <p className="diary-field-help">
            {tr("The due date follows the selected bill month. Choose manual entry for an exception.")}
          </p>
        </>
      ) : null}
      <Field
        name="due_on"
        label={tr("Payment due date")}
        type="date"
        value={automaticDue ? dueCycleDate(month, card) : record?.due_on}
      />
      <Amount value={record?.amount} />
      <Currency value={record ? record.currency : card.currency} readOnly={!!record?.repayment_count} />
      <p className="diary-field-help cards-wide">
        {tr(
          "Amount and currency must be entered together. Clear both for an unknown amount. A bill with repayments keeps its currency.",
        )}
      </p>
      <Textarea name="notes" label={tr("Notes")} value={record?.notes} links />
      <div className="wallet-actions cards-wide">
        <CardSubmit kind="bill" />
        <a
          className="text-link"
          href={record ? `${CARDS}/${card.id}/bills/${record.id}` : `${CARDS}/${card.id}?view=bills`}
        >
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
export function RepaymentForm({
  card,
  bill,
  record,
}: {
  card: WalletCard;
  bill: CardBill;
  record?: CardRepayment;
}) {
  const tr = useTranslations();
  return (
    <form action={cardFormAction} className="wallet-form cards-form">
      <Hidden name="operation" value="save-repayment" />
      <Parent card={card} bill={bill} />
      <Identity record={record} />
      <p className="diary-field-help cards-wide">
        {tr("Record a payment you made. These records do not confirm settlement with the bank.")}
      </p>
      <Field name="paid_on" label={tr("Payment date")} type="date" value={record?.paid_on} required />
      <Amount value={record?.amount} label={tr("Amount paid")} required />
      <Currency value={bill.currency} required readOnly />
      <Textarea name="notes" label={tr("Notes")} value={record?.notes} links />
      <div className="wallet-actions cards-wide">
        <CardSubmit kind="repayment" />
        <a className="text-link" href={`${CARDS}/${card.id}/bills/${bill.id}`}>
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
type BenefitAccounts = Awaited<ReturnType<typeof getBenefitAccounts>>;

export function BenefitAccountOptions({ options }: { options: BenefitAccounts }) {
  return (
    <>
      {benefitAccountGroups(options).map(({ label, kind, items }) => (
        <optgroup label={label} key={kind}>
          {items.map((item) => (
            <option key={item.id} value={`${kind}:${item.id}`}>
              {item.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

export function benefitAccountGroups(options: BenefitAccounts) {
  return [
    { label: "Credit", kind: "credit", items: options.cards },
    { label: "Balances", kind: "balance", items: options.accounts },
    { label: "Membership", kind: "membership", items: options.memberships },
  ];
}

function linkedAccount(record: CardBenefit) {
  if (record.card_id) return `credit:${record.card_id}`;
  if (record.account_id) return `balance:${record.account_id}`;
  if (record.membership_id) return `membership:${record.membership_id}`;
  return "";
}

export function BenefitForm({
  record,
  options,
  association = "",
}: {
  record?: CardBenefit;
  options: BenefitAccounts;
  association?: string;
}) {
  const tr = useTranslations();
  return (
    <form action={benefitFormAction} className="wallet-form cards-form">
      <Hidden name="operation" value="save-benefit" />
      <Identity record={record} />
      <Field name="title" label={tr("Benefit / Offer name")} value={record?.title} required />
      <Field name="provider_name" label={tr("Brand / Store / Provider")} value={record?.provider_name} />
      <label className="diary-field">
        <span>{tr("Linked account (optional)")}</span>
        <select name="association" defaultValue={record ? linkedAccount(record) : association}>
          <option value="">{tr("No linked account")}</option>
          <BenefitAccountOptions options={options} />
        </select>
        <small>{tr("A brand or store offer does not need an account.")}</small>
      </label>
      <Select name="validity" label={tr("Validity")} value={record?.validity} options={validityLabels} />
      <Textarea name="rules" label={tr("Features and rules")} value={record?.rules} max={10000} />
      <Field name="starts_on" label={tr("Starts on")} value={record?.starts_on} type="date" />
      <Field name="ends_on" label={tr("Ends on (inclusive)")} value={record?.ends_on} type="date" />
      <p className="diary-field-help cards-wide">
        {tr(
          "Use Long-term for standing features such as foreign-currency fees. Selecting Long-term clears the end date; an empty end date alone does not mean permanent.",
        )}
      </p>
      <Select
        name="registration"
        label={tr("Registration")}
        value={record?.registration}
        options={registrationLabels}
      />
      <Field name="register_by" label={tr("Registration deadline")} value={record?.register_by} type="date" />
      <Field name="registered_on" label={tr("Registered on")} value={record?.registered_on} type="date" />
      <p className="diary-field-help cards-wide">
        {tr(
          "Registration is separate from validity. Registered does not mean reward conditions have been met. Changing registration clears dates that no longer apply.",
        )}
      </p>
      <Field
        name="source_url"
        label={tr("Source URL / Email link")}
        type="url"
        value={record?.source_url}
        max={2000}
      />
      <Textarea name="notes" label={tr("Notes")} value={record?.notes} />
      <div className="wallet-actions cards-wide">
        <CardSubmit kind="benefit" standaloneBenefit />
        <a className="text-link" href={BENEFITS}>
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
export function CardDelete({
  kind,
  card,
  bill,
  record,
}: {
  kind: "card" | "bill" | "benefit" | "repayment";
  card: WalletCard;
  bill?: CardBill;
  record: { id: string; revision: number };
}) {
  return (
    <form action={cardFormAction}>
      <Hidden name="operation" value={`delete-${kind}`} />
      <Identity record={record} />
      {kind !== "card" ? <Parent card={card} bill={bill} /> : null}
      <CardSubmit kind={kind} deleting />
    </form>
  );
}
export function RepaymentAccess({ card }: { card: WalletCard }) {
  const tr = useTranslations();
  return (
    <section className="cards-access">
      <h3>{tr("Repayment access")}</h3>
      {card.access_type === "website" ? (
        <a
          href={card.access_value}
          className="wallet-manage-link text-link"
          target="_blank"
          rel="noopener noreferrer"
        >
          {card.access_value}
        </a>
      ) : (
        <p>
          <CardText
            value={card.access_type ? `${repaymentAccess[card.access_type]} · ${card.access_value}` : ""}
          />
        </p>
      )}
      {card.access_notes ? (
        <p>
          <CardText value={card.access_notes} />
        </p>
      ) : null}
    </section>
  );
}
function StatementDates({
  bill,
}: {
  bill: Pick<CardBill, "period_starts_on" | "period_ends_on" | "issued_on">;
}) {
  const tr = useTranslations();
  return (
    <span className="cards-statement-dates">
      <span>
        {bill.period_starts_on || bill.period_ends_on
          ? `${bill.period_starts_on ?? tr("Start not recorded")} – ${bill.period_ends_on ?? tr("End not recorded")}`
          : tr("Spending period not recorded")}
      </span>
      {bill.issued_on ? (
        <span>
          {tr("Statement date")} {bill.issued_on}
        </span>
      ) : null}
    </span>
  );
}
function MarkBillPaid({ bill, today }: { bill: CardBill; today: string }) {
  const tr = useTranslations();
  const progress = billProgress(bill, today);
  if (progress.remaining === null)
    return (
      <a
        className="cards-add-amount text-link"
        href={`${CARDS}/${bill.card_id}/edit?kind=bill&record=${bill.id}`}
      >
        {tr("Add amount first")}
      </a>
    );
  if (progress.settled) return null;
  return (
    <form
      action={cardFormAction}
      className="cards-mark-paid"
      aria-label={
        tr.zh
          ? `将 ${bill.card_name} ${bill.bill_month} 标记为已还清`
          : `Mark ${bill.card_name} ${bill.bill_month} as paid`
      }
    >
      <Hidden name="operation" value="mark-paid" />
      <Hidden name="card_id" value={bill.card_id} />
      <Hidden name="card_revision" value={bill.card_revision} />
      <Hidden name="bill_id" value={bill.id} />
      <Hidden name="bill_revision" value={bill.revision} />
      <CardSubmit kind="repayment" markPaid />
    </form>
  );
}
export function CardRepaymentTable({
  cards,
  bills,
  today,
  month,
}: {
  month: string;
  cards: WalletCard[];
  bills: (CardBill & { summary_total: number })[];
  today: string;
}) {
  const tr = useTranslations();
  return (
    <div className="cards-table-wrap">
      <table className="cards-table">
        <caption className="sr-only">
          {tr("Credit account bills for")} {month}.
        </caption>
        <thead>
          <tr>
            <th scope="col">{tr("Credit account")}</th>
            <th scope="col">{tr("Bill month")}</th>
            <th scope="col">{tr("Amount due")}</th>
            <th scope="col">{tr("Due date")}</th>
            <th scope="col">{tr("Status")}</th>
          </tr>
        </thead>
        {cards.map((card) => {
          const records = bills.filter((bill) => bill.card_id === card.id);
          const extra = (records[0]?.summary_total ?? 0) - records.length;
          return (
            <tbody key={card.id}>
              {(records.length ? records : [null]).map((bill, index) => {
                const progress = bill ? billProgress(bill, today) : null;
                return (
                  <tr key={bill?.id ?? card.id}>
                    {index === 0 ? (
                      <th scope="rowgroup" rowSpan={Math.max(1, records.length)} className="cards-identity">
                        <a href={`${CARDS}/${card.id}`}>
                          <CardText value={card.name} />
                        </a>
                        <span className="cards-identity-sub">
                          <CardText value={card.issuer} />
                          {card.last_four ? ` · •••• ${card.last_four}` : ""}
                        </span>
                        <span className="cards-identity-sub">
                          {tr(cardTypes[card.card_type])}
                          {card.currency ? ` · ${card.currency}` : ""}
                          {card.status === "inactive" ? " " + tr("· Inactive") : ""}
                        </span>
                        {extra > 0 ? (
                          <a
                            className="cards-more text-link"
                            href={`${CARDS}/${card.id}?view=bills&month=${month}`}
                          >
                            {extra} {tr("more bills →")}
                          </a>
                        ) : null}
                        <a className="cards-more text-link" href={`${CARDS}/${card.id}?view=bills`}>
                          {tr("Bill history →")}
                        </a>
                      </th>
                    ) : null}
                    {bill && progress ? (
                      <>
                        <td data-label={tr("Bill month")} className="cards-statement-cell">
                          <a className="cards-bill-link" href={`${CARDS}/${card.id}/bills/${bill.id}`}>
                            {bill.bill_month}
                          </a>
                          <StatementDates bill={bill} />
                        </td>
                        <td data-label={tr("Amount due")} className="cards-numeric">
                          {cardMoney(bill.amount, bill.currency)}
                        </td>
                        <td data-label={tr("Due date")}>
                          {bill.due_on ?? "—"}
                          {progress.workflowStatus === "pending" && progress.notice ? (
                            <small className={progress.notice === "Overdue" ? "cards-overdue" : ""}>
                              {progress.notice}
                            </small>
                          ) : null}
                        </td>
                        <td data-label={tr("Status")}>
                          <BillStatus bill={bill} today={today} />
                          <MarkBillPaid bill={bill} today={today} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td data-label={tr("Bill month")} className="cards-statement-cell">
                          —
                          <small>
                            {tr("No bill recorded for")} {month}.
                          </small>
                          {hasBillingCycle(card) ? (
                            <>
                              <small>{tr("Expected dates")}</small>
                              <StatementDates bill={billingCycleDates(month, card)} />
                            </>
                          ) : null}
                        </td>
                        <td data-label={tr("Amount due")} className="cards-numeric">
                          —
                        </td>
                        <td data-label={tr("Due date")}>—</td>
                        <td data-label={tr("Status")}>—</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
export function BillStatus({ bill, today }: { bill: CardBill; today: string }) {
  const tr = useTranslations();
  const status = billProgress(bill, today).workflowStatus;
  return (
    <span className={`cards-workflow cards-workflow-${status}`}>
      {tr(billStatusLabels[status])}
      {status === "automatic" ? <small>{tr("Payment not confirmed")}</small> : null}
    </span>
  );
}
export function BillHistoryTable({ bills, today }: { bills: CardBill[]; today: string }) {
  const tr = useTranslations();
  if (!bills.length)
    return <p className="knowledge-card wallet-empty">{tr("No matching bills recorded.")}</p>;
  return (
    <div className="cards-table-wrap">
      <table className="cards-table">
        <caption className="sr-only">{tr("Bills and repayments, newest bill month first")}</caption>
        <thead>
          <tr>
            {[tr("Credit account"), tr("Bill month"), tr("Amount due"), tr("Due date"), tr("Status")].map(
              (label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        {bills.map((bill) => (
          <tbody key={bill.id}>
            <tr>
              <th scope="row" className="cards-identity">
                <a href={`${CARDS}/${bill.card_id}`}>
                  <CardText value={bill.card_name} />
                </a>
              </th>
              <td data-label={tr("Bill month")}>
                <a className="cards-bill-link" href={`${CARDS}/${bill.card_id}/bills/${bill.id}`}>
                  {bill.bill_month}
                </a>
              </td>
              <td data-label={tr("Amount due")} className="cards-numeric">
                {cardMoney(bill.amount, bill.currency)}
              </td>
              <td data-label={tr("Due date")}>{bill.due_on ?? "—"}</td>
              <td data-label={tr("Status")}>
                <BillStatus bill={bill} today={today} />
                <MarkBillPaid bill={bill} today={today} />
              </td>
            </tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}
export function BillEntry({
  bill,
  today,
  showRemaining = false,
}: {
  bill: CardBill;
  today: string;
  showRemaining?: boolean;
}) {
  const tr = useTranslations();
  const progress = billProgress(bill, today);
  return (
    <article className="knowledge-card cards-entry">
      <div className="cards-entry-heading">
        <div>
          <h3>
            <a href={`${CARDS}/${bill.card_id}/bills/${bill.id}`}>
              <CardText value={bill.card_name} /> · {bill.bill_month}
            </a>
          </h3>
          <StatementDates bill={bill} />
          <p>
            {tr("Due")} {bill.due_on ?? tr("date not recorded")}
          </p>
          <BillStatus bill={bill} today={today} />
        </div>
        {(progress.workflowStatus === "pending" && progress.notice) || !bill.due_on ? (
          <div className="cards-status">
            {progress.notice ? (
              <span className={progress.notice === "Overdue" ? "cards-overdue" : ""}>{progress.notice}</span>
            ) : null}
            {!bill.due_on ? <span>{tr("Due date not recorded")}</span> : null}
          </div>
        ) : null}
      </div>
      <dl className="cards-money">
        <div>
          <dt>{tr("Amount due")}</dt>
          <dd>{cardMoney(bill.amount, bill.currency)}</dd>
        </div>
        <div>
          <dt>{tr("Recorded paid")}</dt>
          <dd>{bill.currency ? cardMoney(bill.paid, bill.currency) : tr("No repayments")}</dd>
        </div>
        {showRemaining ? (
          <div>
            <dt>{tr("Remaining")}</dt>
            <dd>{cardMoney(progress.remaining, bill.currency)}</dd>
          </div>
        ) : null}
      </dl>
      <MarkBillPaid bill={bill} today={today} />
      <a className="text-link" href={`${CARDS}/${bill.card_id}/bills/${bill.id}`}>
        {tr("View bill and repayments →")}
      </a>
    </article>
  );
}
export function BenefitEntry({
  record,
  today,
}: {
  record: Awaited<ReturnType<typeof getCardBenefits>>["records"][number];
  today: string;
}) {
  const tr = useTranslations();
  const state = benefitState(record, today);
  const registrationOpen = record.registration_due;
  const registrationLabel = record.registration
    ? tr(registrationLabels[record.registration])
    : record.register_by
      ? tr("Check registration")
      : tr("Registration unknown");
  return (
    <article id={`benefit-${record.id}`} className="knowledge-card cards-entry benefit-entry">
      <div className="cards-entry-heading">
        <div>
          <h3>
            <CardText value={record.title} />
          </h3>
          {record.provider_name ? (
            <p>
              <CardText value={record.provider_name} />
            </p>
          ) : null}
          {record.membership_id ? (
            <a className="text-link" href={`/wallet/memberships?id=${record.membership_id}`}>
              <CardText value={record.membership_name} />
            </a>
          ) : null}
          {record.card_id || record.account_id ? (
            <a
              className="text-link"
              href={
                record.card_id ? `${CARDS}/${record.card_id}` : `/wallet/accounts/${record.account_id}/topups`
              }
            >
              <CardText value={record.card_name || record.account_name} />
            </a>
          ) : null}
        </div>
        <div className="cards-status">
          {record.ready ? (
            <span className="benefit-emphasis">
              <CircleCheck size={13} aria-hidden="true" />
              {tr("Ready now")}
            </span>
          ) : null}
          <span className={registrationOpen ? "benefit-emphasis" : undefined}>
            {record.registration === "pending" && registrationOpen ? tr("Register first") : registrationLabel}
          </span>
          {state !== "Not recorded" ? <span>{tr(state)}</span> : null}
        </div>
      </div>
      <dl className="benefit-dates">
        {record.register_by ? (
          <div>
            <dt>{tr("Registration deadline")}</dt>
            <dd>
              <time dateTime={record.register_by}>{record.register_by}</time>
              {record.registration !== "registered" && (registrationOpen || record.register_by < today) ? (
                <strong> · {benefitCountdown(record.register_by, today)}</strong>
              ) : null}
            </dd>
          </div>
        ) : null}
        {record.ends_on ? (
          <div>
            <dt>{tr("Ends on (inclusive)")}</dt>
            <dd>
              <time dateTime={record.ends_on}>{record.ends_on}</time>
              {record.expiring ? <strong> · {benefitCountdown(record.ends_on, today)}</strong> : null}
            </dd>
          </div>
        ) : null}
        {record.starts_on ? (
          <div>
            <dt>{tr("Starts on")}</dt>
            <dd>{record.starts_on}</dd>
          </div>
        ) : null}
        {record.registered_on ? (
          <div>
            <dt>{tr("Registered on")}</dt>
            <dd>{record.registered_on}</dd>
          </div>
        ) : null}
      </dl>
      <div className="benefit-footer">
        {record.source_url ? (
          <a className="text-link" href={record.source_url} target="_blank" rel="noopener noreferrer">
            {tr("Open source")} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        ) : null}
        <details className="benefit-details">
          <summary>
            <ChevronDown size={15} aria-hidden="true" /> {tr("Details")}
          </summary>
          {record.rules ? (
            <p>
              <CardText value={record.rules} />
            </p>
          ) : null}
          {record.notes ? (
            <p>
              <strong>{tr("Notes")}</strong>
              <br />
              <CardText value={record.notes} />
            </p>
          ) : null}
          <div className="wallet-actions">
            <a className="text-link" href={`${BENEFITS}/${record.id}/edit`}>
              {tr("Edit benefit")}
            </a>
            <form action={benefitFormAction}>
              <Hidden name="operation" value="delete-benefit" />
              <Identity record={record} />
              <CardSubmit kind="benefit" deleting standaloneBenefit />
            </form>
          </div>
        </details>
      </div>
    </article>
  );
}
export function CardsPagination({ page, pages, base }: { page: number; pages: number; base: string }) {
  const tr = useTranslations();
  const href = (value: number) => `${base}${base.includes("?") ? "&" : "?"}page=${value}`;
  return pages > 1 ? (
    <nav className="quant-pagination" aria-label={tr("Records pagination")}>
      {page > 1 ? <a href={href(page - 1)}>{tr("← Previous")}</a> : <span />}
      <span>
        {tr("Page")} {page} {tr("of")} {pages}
      </span>
      {page < pages ? <a href={href(page + 1)}>{tr("Next →")}</a> : <span />}
    </nav>
  ) : null;
}
const quickViews = [
  { key: "expiring", Icon: AlarmClock, hint: `Ends today or within ${benefitWindowDays} days` },
  { key: "registration", Icon: ClipboardList, hint: "Pending or needs confirmation" },
  { key: "ready", Icon: CircleCheck, hint: "Registered or no sign-up needed" },
] as const;

export function BenefitFilters({
  base,
  filter,
  counts,
}: {
  base: string;
  filter: BenefitView;
  counts: Record<BenefitView, number>;
}) {
  const tr = useTranslations();
  const link = (key: BenefitView) => ({
    href: `${base}&filter=${key}`,
    "aria-current": filter === key ? ("page" as const) : undefined,
  });
  return (
    <>
      <nav className="benefit-quick" aria-label={tr("Offer shortcuts")}>
        {quickViews.map(({ key, Icon, hint }) => (
          <a key={key} {...link(key)} title={tr(hint)}>
            <Icon size={18} className={`benefit-icon-${key}`} aria-hidden="true" />
            <strong>{counts[key]}</strong>
            <span>{tr(benefitViews[key])}</span>
            <small>{tr(hint)}</small>
          </a>
        ))}
      </nav>
      <nav className="cards-filter" aria-label={tr("Benefit validity")}>
        {(["active", "permanent", "limited", "ended", "all"] as const).map((key) => (
          <a key={key} {...link(key)}>
            {tr(benefitViews[key])} <span>{counts[key]}</span>
          </a>
        ))}
      </nav>
    </>
  );
}
