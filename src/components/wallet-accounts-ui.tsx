import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { ChevronDown, ExternalLink } from "lucide-react";
import { walletFormAction } from "@/app/(knowledge)/wallet/actions";
import { WalletSubmit } from "@/components/wallet-controls";
import { accessLabels, recordLabels, accountMoney, topupsPath } from "@/lib/wallet-account-format";
import { quantLang } from "@/lib/quant-format";
import type { WalletAccount, AccountTopup } from "@/lib/wallet-accounts";

function Text({ value }: { value: string }) {
  return (
    <span lang={quantLang(value)} dir="auto">
      {value || "—"}
    </span>
  );
}
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}
function Amount({
  name,
  label,
  value,
  signed = false,
  required = false,
}: {
  name: string;
  label: string;
  value?: string | null;
  signed?: boolean;
  required?: boolean;
}) {
  return (
    <label className="diary-field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <input
        name={name}
        type="text"
        inputMode="decimal"
        maxLength={16}
        pattern={signed ? "-?[0-9]{1,10}([.][0-9]{1,4})?" : "[0-9]{1,10}([.][0-9]{1,4})?"}
        defaultValue={value ?? ""}
        required={required}
      />
    </label>
  );
}
function Currency({ value, required = false }: { value?: string | null; required?: boolean }) {
  const tr = useTranslations();
  return (
    <label className="diary-field">
      <span>
        {tr("Currency")}
        {required ? " *" : ""}
      </span>
      <input
        name="currency"
        list="account-currencies"
        maxLength={3}
        pattern="[A-Za-z]{3}"
        placeholder={tr("e.g. HKD")}
        defaultValue={value ?? ""}
        required={required}
      />
      <datalist id="account-currencies">
        {Intl.supportedValuesOf("currency").map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </label>
  );
}
export function AccountsUnavailable() {
  const tr = useTranslations();
  return (
    <section className="knowledge-card wallet-empty">
      <h2>{tr("Balances are unavailable")}</h2>
      <p>{tr("Storage could not be reached. Please try again later.")}</p>
    </section>
  );
}
export function AccountForm({ record, back }: { record?: WalletAccount; back: string }) {
  const tr = useTranslations();
  return (
    <form action={walletFormAction} className="diary-form wallet-form">
      <Hidden name="operation" value="save-account" />
      <Hidden name="back" value={back} />
      {record ? (
        <>
          <Hidden name="id" value={record.id} />
          <Hidden name="revision" value={record.revision} />
        </>
      ) : null}
      <p className="diary-field-help">
        {tr(
          "Only the name is required. Keep unknown details empty. Balance is your last confirmed amount, not a live provider balance.",
        )}
      </p>
      <label className="diary-field">
        <span>{tr("Name *")}</span>
        <input name="name" required maxLength={160} defaultValue={record?.name ?? ""} dir="auto" />
      </label>
      <label className="diary-field">
        <span>{tr("Account / Number")}</span>
        <input name="account_number" maxLength={320} defaultValue={record?.account_number ?? ""} dir="auto" />
      </label>
      <fieldset className="wallet-price-fields">
        <legend>{tr("Current balance")}</legend>
        <div className="wallet-form-grid">
          <Amount name="balance" label={tr("Balance")} value={record?.balance} signed />
          <Currency value={record?.currency} />
        </div>
        <label className="diary-field">
          <span>{tr("Balance checked on")}</span>
          <input
            name="balance_checked_on"
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            defaultValue={record?.balance_checked_on ?? ""}
          />
        </label>
        <p className="diary-field-help">
          {tr(
            "A known balance needs a currency and confirmation date. Zero means no remaining balance; a blank amount is unknown. Negative balances are allowed. Currency can be recorded before the balance is known.",
          )}
        </p>
      </fieldset>
      <fieldset className="wallet-price-fields">
        <legend>{tr("Management access")}</legend>
        <label className="diary-field">
          <span>{tr("Type")}</span>
          <select name="access_type" defaultValue={record?.access_type ?? ""}>
            <option value="">{tr("Not recorded")}</option>
            {Object.entries(accessLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {tr(label)}
              </option>
            ))}
          </select>
        </label>
        <label className="diary-field">
          <span>{tr("Website URL, app name or mini program path")}</span>
          <input name="access_value" maxLength={2000} defaultValue={record?.access_value ?? ""} dir="auto" />
        </label>
        <p className="diary-field-help">
          {tr(
            "Choose a type and enter its destination together. Website URLs open in a new tab. App and WeChat mini program names or opening instructions appear as text.",
          )}
        </p>
      </fieldset>
      <label className="diary-field">
        <span>{tr("Notes")}</span>
        <textarea
          name="notes"
          rows={4}
          maxLength={5000}
          defaultValue={record?.notes ?? ""}
          lang={quantLang(record?.notes ?? "")}
          dir="auto"
        />
      </label>
      <div className="wallet-actions">
        <WalletSubmit account />
        <a className="diary-button diary-button-secondary" href={back}>
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
export function TopupEntry({
  record,
  back,
  page = 1,
  compact = false,
}: {
  record: AccountTopup;
  back: string;
  page?: number;
  compact?: boolean;
}) {
  const tr = useTranslations();
  return (
    <article className="wallet-history-entry" id={`topup-${record.id}`}>
      <div className="wallet-history-line">
        <div className="wallet-history-description">
          <small>
            <time dateTime={record.event_date}>{record.event_date}</time>
          </small>
          <h4>
            <Text value={record.description || tr(recordLabels[record.record_type])} />
          </h4>
          <small>{record.description ? tr(recordLabels[record.record_type]) : null}</small>
        </div>
        {record.amount !== null ? (
          <span>
            {record.record_type === "topup"
              ? tr("Paid")
              : record.record_type === "spending"
                ? tr("Spent")
                : tr("Amount")}{" "}
            {accountMoney(record.amount, record.currency)}
          </span>
        ) : null}
        {record.credited !== null ? (
          <span>
            {tr("Credited")} {accountMoney(record.credited, record.currency)}
          </span>
        ) : null}
        {record.balance_after !== null ? (
          <span>
            {tr("Balance")} {accountMoney(record.balance_after, record.currency)}
          </span>
        ) : null}
        {record.receipt_url ? (
          <a
            className="text-link wallet-external"
            href={record.receipt_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr("Open receipt")} <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : null}
      </div>
      {!compact ? (
        <>
          {record.payment_method ? (
            <p className="wallet-history-notes">
              {tr("Payment method:")} <Text value={record.payment_method} />
            </p>
          ) : null}
          {record.notes ? (
            <p className="wallet-history-notes">
              <Text value={record.notes} />
            </p>
          ) : null}
          <div className="wallet-actions">
            <a
              className="diary-button diary-button-secondary"
              href={`/wallet/accounts/${record.account_id}/topups/${record.id}/edit?${new URLSearchParams({ back, page: String(page) })}`}
            >
              {tr("Edit record")}
            </a>
            <form action={walletFormAction}>
              <Hidden name="operation" value="delete-topup" />
              <Hidden name="account_id" value={record.account_id} />
              <Hidden name="id" value={record.id} />
              <Hidden name="revision" value={record.revision} />
              <Hidden name="back" value={back} />
              <Hidden name="history_page" value={page} />
              <WalletSubmit deleting topup />
            </form>
          </div>
        </>
      ) : null}
    </article>
  );
}
export function AccountEntry({
  record,
  back,
  topups,
}: {
  record: WalletAccount;
  back: string;
  topups: AccountTopup[];
}) {
  const tr = useTranslations();
  return (
    <details className="wallet-entry" id={`account-${record.id}`}>
      <summary className="wallet-row wallet-account-row">
        <span className="wallet-service">
          <strong>
            <Text value={record.name} />
          </strong>
        </span>
        <span data-label={tr("Balance")}>{accountMoney(record.balance, record.currency)}</span>
        <span className="wallet-date">
          <small>{tr("Balance checked")}</small>
          {record.balance_checked_on ? (
            <time dateTime={record.balance_checked_on}>{record.balance_checked_on}</time>
          ) : (
            <span>{tr("Not recorded")}</span>
          )}
        </span>
        <ChevronDown className="wallet-chevron" aria-hidden="true" />
      </summary>
      <div className="wallet-entry-body">
        <dl className="wallet-facts wallet-account-facts">
          <div>
            <dt>{tr("Account / Number")}</dt>
            <dd>
              <Text value={record.account_number} />
            </dd>
          </div>
          <div>
            <dt>
              {tr("Management access")}
              {record.access_type
                ? ` · ${tr(accessLabels[record.access_type as keyof typeof accessLabels])}`
                : ""}
            </dt>
            <dd>
              {record.access_type === "website" ? (
                <a
                  className="text-link wallet-management-link"
                  href={record.access_value}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Text value={record.access_value} />
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              ) : (
                <Text value={record.access_value} />
              )}
            </dd>
          </div>
        </dl>
        {record.notes ? (
          <div className="wallet-notes">
            <h3>{tr("Notes")}</h3>
            <p>
              <Text value={record.notes} />
            </p>
          </div>
        ) : null}
        <section className="wallet-history-preview" aria-label={tr("Records")}>
          <div className="wallet-history-heading">
            <h3>{tr("Records")}</h3>
            <div className="wallet-actions">
              <a
                className="text-link"
                href={`/wallet/accounts/${record.id}/topups/new?${new URLSearchParams({ back })}`}
              >
                {tr("Add record")}
              </a>
              {topups.length ? (
                <a className="text-link" href={topupsPath(record.id, back)}>
                  {tr("View all records")}
                </a>
              ) : null}
            </div>
          </div>
          {topups.length ? (
            topups.map((t) => <TopupEntry key={t.id} record={t} back={back} compact />)
          ) : (
            <p className="diary-field-help">
              {tr("No records yet. Add a top-up, balance check, spending or another account record.")}
            </p>
          )}
        </section>
        <div className="wallet-actions">
          <a
            className="diary-button diary-button-secondary"
            href={`/wallet/accounts/${record.id}/edit?${new URLSearchParams({ back })}`}
          >
            {tr("Edit")}
          </a>
          <form action={walletFormAction}>
            <Hidden name="operation" value="delete-account" />
            <Hidden name="id" value={record.id} />
            <Hidden name="revision" value={record.revision} />
            <Hidden name="back" value={back} />
            <Hidden name="child_revision" value={record.child_revision} />
            <WalletSubmit deleting account />
          </form>
        </div>
      </div>
    </details>
  );
}
export function TopupForm({
  account,
  record,
  back,
  page = 1,
}: {
  account: WalletAccount;
  record?: AccountTopup;
  back: string;
  page?: number;
}) {
  const tr = useTranslations();
  const type = record?.record_type ?? "topup";
  return (
    <form action={walletFormAction} className="diary-form wallet-form">
      <Hidden name="operation" value="save-topup" />
      <Hidden name="account_id" value={account.id} />
      <Hidden name="account_revision" value={account.revision} />
      <Hidden name="back" value={back} />
      {record ? (
        <>
          <Hidden name="id" value={record.id} />
          <Hidden name="revision" value={record.revision} />
        </>
      ) : null}
      <label className="diary-field">
        <span>{tr("Record type")}</span>
        <select name="record_type" defaultValue={type}>
          {Object.entries(recordLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {tr(label)}
            </option>
          ))}
        </select>
      </label>
      <label className="diary-field">
        <span data-record-description-label>
          {tr("Description")}
          {type === "other" ? " *" : ""}
        </span>
        <input
          name="description"
          maxLength={160}
          required={type === "other"}
          defaultValue={record?.description ?? ""}
          dir="auto"
        />
      </label>
      <p className="diary-field-help">
        {tr(
          "Add one record at a time. Top-up is the default. Changing type clears monetary amounts so you can confirm their new meaning.",
        )}
      </p>
      <label className="diary-field">
        <span>{tr("Date *")}</span>
        <input
          name="event_date"
          required
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          defaultValue={record?.event_date ?? ""}
        />
      </label>
      <div className="wallet-form-grid">
        <div data-record-amount hidden={type === "check"}>
          <Amount
            name="amount"
            label={
              type === "spending" ? tr("Amount spent") : type === "other" ? tr("Amount") : tr("Amount paid")
            }
            value={record?.amount}
            required={type === "topup" || type === "spending"}
          />
        </div>
        <Currency value={record?.currency ?? account.currency} required={type !== "other"} />
      </div>
      <div data-record-credit hidden={type !== "topup"}>
        <Amount name="credited" label={tr("Amount credited")} value={record?.credited} />
        <p className="diary-field-help">
          {tr("Optional. Record the amount received, including a recharge bonus.")}
        </p>
      </div>
      <Amount
        name="balance_after"
        label={type === "check" ? tr("Observed balance") : tr("Balance after")}
        value={record?.balance_after}
        signed
        required={type === "check"}
      />
      <p className="diary-field-help">
        {tr(
          "All monetary fields use the selected currency. Balance check needs an observed balance. Other needs a description and can omit all amounts.",
        )}
      </p>
      {record ? (
        <p className="diary-field-help">
          {tr(
            "Editing a past record does not change the current account balance. Use Edit account to correct it separately.",
          )}
        </p>
      ) : (
        <>
          <label className="wallet-balance-option">
            <input type="checkbox" name="update_balance" value="yes" defaultChecked />
            <span>{tr("Use the recorded balance as the current account balance")}</span>
          </label>
          <p className="diary-field-help">
            {tr(
              "Only applies when you enter a balance. It uses the record date as the confirmation date and must match the account currency and not predate the latest confirmation. Uncheck for historical records. Leaving the balance empty never changes the current balance. Paid or spent amounts are never automatically added or subtracted.",
            )}
          </p>
        </>
      )}
      <label className="diary-field">
        <span>{tr("Payment method")}</span>
        <input name="payment_method" maxLength={300} defaultValue={record?.payment_method ?? ""} dir="auto" />
      </label>
      <label className="diary-field">
        <span>{tr("Receipt link")}</span>
        <input name="receipt_url" type="url" maxLength={2000} defaultValue={record?.receipt_url ?? ""} />
        <small className="diary-field-help">
          {tr("Email webpage or receipt URL. Displays as Open receipt.")}
        </small>
      </label>
      <label className="diary-field">
        <span>{tr("Notes")}</span>
        <textarea
          name="notes"
          rows={4}
          maxLength={5000}
          defaultValue={record?.notes ?? ""}
          lang={quantLang(record?.notes ?? "")}
          dir="auto"
        />
      </label>
      <div className="wallet-actions">
        <WalletSubmit topup />
        <a className="diary-button diary-button-secondary" href={topupsPath(account.id, back, page)}>
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
