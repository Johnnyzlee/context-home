import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { ExternalLink } from "lucide-react";
import { walletFormAction } from "@/app/(knowledge)/wallet/actions";
import { WalletSubmit } from "@/components/wallet-controls";
import { walletHistoryAmount, walletHistoryPath, walletUrl } from "@/lib/wallet-format";
import { quantLang } from "@/lib/quant-format";
import type { SubscriptionHistory } from "@/lib/wallet";

function Text({ value }: { value: string }) {
  return (
    <span lang={quantLang(value)} dir="auto">
      {value}
    </span>
  );
}
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}

export function WalletEmailLink({ url }: { url: string }) {
  const tr = useTranslations();
  try {
    if (!walletUrl(url)) return null;
  } catch {
    return null;
  }
  return (
    <a className="text-link wallet-external" href={url} target="_blank" rel="noopener noreferrer">
      {tr("Open email")} <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

export function WalletHistoryEntry({
  record,
  back,
  page = 1,
  compact = false,
}: {
  record: SubscriptionHistory;
  back: string;
  page?: number;
  compact?: boolean;
}) {
  const tr = useTranslations();
  return (
    <article className="wallet-history-entry" id={`history-${record.id}`}>
      <div className="wallet-history-line">
        <div className="wallet-history-description">
          <small>
            {record.event_date ? (
              <time dateTime={record.event_date}>{record.event_date}</time>
            ) : (
              tr("Date not recorded")
            )}
          </small>
          <h4>
            <Text value={record.title} />
          </h4>
        </div>
        <span className="wallet-history-amount">{walletHistoryAmount(record)}</span>
        {record.email_url ? <WalletEmailLink url={record.email_url} /> : null}
      </div>
      {!compact && record.notes ? (
        <p className="wallet-history-notes">
          <Text value={record.notes} />
        </p>
      ) : null}
      {!compact ? (
        <div className="wallet-actions">
          <a
            className="diary-button diary-button-secondary"
            href={`/wallet/${record.subscription_id}/history/${record.id}/edit?${new URLSearchParams({ back, page: String(page) })}`}
          >
            {tr("Edit record")}
          </a>
          <form action={walletFormAction}>
            <Hidden name="operation" value="delete-history" />
            <Hidden name="subscription_id" value={record.subscription_id} />
            <Hidden name="id" value={record.id} />
            <Hidden name="revision" value={record.revision} />
            <Hidden name="back" value={back} />
            <Hidden name="history_page" value={page} />
            <WalletSubmit deleting history />
          </form>
        </div>
      ) : null}
    </article>
  );
}

export function WalletHistoryPreview({
  subscriptionId,
  records,
  back,
}: {
  subscriptionId: string;
  records: SubscriptionHistory[];
  back: string;
}) {
  const tr = useTranslations();
  return (
    <section className="wallet-history-preview" aria-label={tr("Subscription history")}>
      <div className="wallet-history-heading">
        <h3>{tr("History")}</h3>
        <div className="wallet-actions">
          <a
            className="text-link"
            href={`/wallet/${subscriptionId}/history/new?${new URLSearchParams({ back })}`}
          >
            {tr("Add record")}
          </a>
          {records.length ? (
            <a className="text-link" href={walletHistoryPath(subscriptionId, back)}>
              {tr("View all history")}
            </a>
          ) : null}
        </div>
      </div>
      {records.length ? (
        <div>
          {records.map((record) => (
            <WalletHistoryEntry key={record.id} record={record} back={back} compact />
          ))}
        </div>
      ) : (
        <p className="diary-field-help">
          {tr("No history yet. Keep past purchases, renewals and receipt emails here.")}
        </p>
      )}
    </section>
  );
}

export function WalletHistoryForm({
  subscriptionId,
  record,
  back,
  page = 1,
}: {
  subscriptionId: string;
  record?: SubscriptionHistory;
  back: string;
  page?: number;
}) {
  const tr = useTranslations();
  return (
    <form action={walletFormAction} className="diary-form wallet-form">
      <Hidden name="operation" value="save-history" />
      <Hidden name="subscription_id" value={subscriptionId} />
      <Hidden name="back" value={back} />
      {record ? (
        <>
          <Hidden name="id" value={record.id} />
          <Hidden name="revision" value={record.revision} />
        </>
      ) : null}
      <p className="diary-field-help">
        {tr(
          "Record what happened. Unknown dates and amounts can stay empty. Saving history does not change the current plan or renewal date.",
        )}
      </p>
      <label className="diary-field">
        <span>{tr("Description *")}</span>
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={record?.title ?? ""}
          placeholder={tr("e.g. Annual renewal")}
          dir="auto"
        />
      </label>
      <label className="diary-field">
        <span>{tr("Record date")}</span>
        <input
          name="event_date"
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          defaultValue={record?.event_date ?? ""}
        />
      </label>
      <fieldset className="wallet-price-fields">
        <legend>{tr("Amount paid")}</legend>
        <div className="wallet-form-grid">
          <label className="diary-field">
            <span>{tr("Amount")}</span>
            <input
              name="amount"
              type="number"
              min="0"
              max="9999999999.9999"
              step="0.0001"
              defaultValue={record?.amount ?? ""}
            />
          </label>
          <label className="diary-field">
            <span>{tr("Currency")}</span>
            <input
              name="currency"
              list="wallet-history-currencies"
              maxLength={3}
              pattern="[A-Za-z]{3}"
              placeholder={tr("e.g. USD")}
              defaultValue={record?.currency ?? ""}
            />
            <datalist id="wallet-history-currencies">
              {Intl.supportedValuesOf("currency").map((currency) => (
                <option key={currency} value={currency} />
              ))}
            </datalist>
          </label>
        </div>
        <p className="diary-field-help">
          {tr(
            "Enter amount and currency together, or leave both empty. Zero means free. This is the amount for this record, not a recurring price.",
          )}
        </p>
      </fieldset>
      <label className="diary-field">
        <span>{tr("Receipt email link")}</span>
        <input name="email_url" type="url" maxLength={2000} defaultValue={record?.email_url ?? ""} />
        <small className="diary-field-help">
          {tr("Paste the email webpage or share link. It will appear as Open email.")}
        </small>
      </label>
      <label className="diary-field">
        <span>{tr("Details")}</span>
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
        <WalletSubmit history />
        <a
          className="diary-button diary-button-secondary"
          href={walletHistoryPath(subscriptionId, back, page)}
        >
          {tr("Cancel")}
        </a>
      </div>
    </form>
  );
}
