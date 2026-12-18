import "server-only";
import { ChevronDown } from "lucide-react";
import { walletFormAction } from "@/app/(knowledge)/wallet/actions";
import { WalletSubmit } from "@/components/wallet-controls";
import { PageHeading } from "@/components/knowledge-ui";
import { quantLang } from "@/lib/quant-format";
import { MEMBERSHIPS, formatPoints } from "@/lib/wallet-membership-format";
import type { Membership } from "@/lib/wallet-memberships";

function Text({ value }: { value: string }) {
  return (
    <span dir="auto" lang={quantLang(value)}>
      {value || "—"}
    </span>
  );
}

export function MembershipsUnavailable() {
  return (
    <section className="knowledge-card wallet-empty">
      <h1>Membership unavailable</h1>
      <p>Storage could not be reached. Please try again later.</p>
    </section>
  );
}

function Identity({ record }: { record: Membership }) {
  return (
    <>
      <input type="hidden" name="id" value={record.id} />
      <input type="hidden" name="revision" value={record.revision} />
    </>
  );
}

function DateField({ label, name, value }: { label: string; name: string; value?: string | null }) {
  return (
    <label className="diary-field">
      <span>{label}</span>
      <input type="date" name={name} min="1900-01-01" max="2100-12-31" defaultValue={value ?? ""} />
    </label>
  );
}

export function MembershipEditor({
  record,
  categories,
  back = MEMBERSHIPS,
}: {
  record?: Membership;
  categories: string[];
  back?: string;
}) {
  const suggestions = [
    "Travel",
    "Airlines",
    "Hotels",
    "Shopping",
    "Food & delivery",
    "Transport",
    "Entertainment",
  ];
  const choices = [
    ...categories,
    ...suggestions.filter(
      (label) => !categories.some((item) => item.toLowerCase() === label.toLowerCase()),
    ),
  ];
  return (
    <div className="wallet-page">
      <PageHeading
        title={record ? "Edit membership" : "Add membership"}
        description="Only the program name is required. Leave unknown details blank."
      />
      <section className="knowledge-card wallet-editor">
        <form action={walletFormAction} className="diary-form wallet-form">
          <input type="hidden" name="operation" value="save-membership" />
          {record && <Identity record={record} />}
          <div className="wallet-form-grid">
            <label className="diary-field">
              <span>Program name *</span>
              <input name="name" required maxLength={160} defaultValue={record?.name} dir="auto" />
            </label>
            <label className="diary-field">
              <span>Category</span>
              <input
                name="category"
                list="membership-categories"
                maxLength={60}
                defaultValue={record?.category}
                placeholder="Choose or type a category"
                dir="auto"
              />
              <datalist id="membership-categories">
                {choices.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            </label>
            <label className="diary-field">
              <span>Member number or account</span>
              <input
                name="member_number"
                maxLength={320}
                defaultValue={record?.member_number}
                dir="auto"
              />
            </label>
            <label className="diary-field">
              <span>Program website</span>
              <input
                name="manage_url"
                type="url"
                maxLength={2000}
                placeholder="https://"
                defaultValue={record?.manage_url}
              />
            </label>
            <label className="diary-field">
              <span>Tier</span>
              <input name="tier" maxLength={100} defaultValue={record?.tier} dir="auto" />
            </label>
            <DateField label="Tier valid through" name="tier_ends_on" value={record?.tier_ends_on} />
          </div>
          <fieldset className="wallet-price-fields">
            <legend>Rewards balance</legend>
            <div className="wallet-form-grid">
              <label className="diary-field">
                <span>Balance</span>
                <input
                  name="points"
                  inputMode="decimal"
                  maxLength={19}
                  pattern="[0-9]{1,14}([.][0-9]{1,4})?"
                  title="Enter up to 14 digits and 4 decimal places."
                  defaultValue={record?.points ? formatPoints(record.points, false) : ""}
                />
              </label>
              <label className="diary-field">
                <span>Unit</span>
                <input
                  name="unit"
                  list="reward-units"
                  maxLength={60}
                  placeholder="e.g. points, coins or miles"
                  defaultValue={record?.unit}
                  dir="auto"
                />
                <datalist id="reward-units">
                  {["points", "coins", "miles", "stars", "stamps"].map((unit) => (
                    <option key={unit} value={unit} />
                  ))}
                </datalist>
              </label>
              <DateField label="Balance checked on" name="checked_on" value={record?.checked_on} />
              <DateField label="Next rewards expiry" name="next_expiry" value={record?.next_expiry} />
            </div>
            <p className="diary-field-help">
              Enter the balance shown by your program. If rewards expire in batches, use the earliest
              expiry date and record the details in Notes.
            </p>
          </fieldset>
          <label className="diary-field">
            <span>Notes</span>
            <textarea
              name="notes"
              rows={4}
              maxLength={5000}
              defaultValue={record?.notes}
              dir="auto"
              lang={quantLang(record?.notes ?? "")}
            />
          </label>
          <div className="wallet-actions">
            <WalletSubmit membership />
            <a href={back} className="diary-button diary-button-secondary">
              Cancel
            </a>
          </div>
        </form>
      </section>
    </div>
  );
}

export function MembershipEntry({
  record,
  q,
  category,
  page,
  open,
  today,
}: {
  record: Membership;
  q: string;
  category: string[];
  page: number;
  open: boolean;
  today: string;
}) {
  const link = new URLSearchParams({ association: `membership:${record.id}` });
  const editParams = new URLSearchParams({ q, page: String(page) });
  for (const item of category) editParams.append("category", item);
  return (
    <details className="wallet-entry" id={`membership-${record.id}`} open={open}>
      <summary className="wallet-row wallet-membership-row">
        <span className="wallet-service">
          <strong>
            <Text value={record.name} />
          </strong>
          {record.category && (
            <small>
              <Text value={record.category} />
            </small>
          )}
          {record.member_number && (
            <small>
              <Text value={record.member_number} />
            </small>
          )}
        </span>
        <span className="wallet-date">
          <span className="sr-only">Tier </span>
          <Text value={record.tier} />
          {record.tier_ends_on && <small>Through {record.tier_ends_on}</small>}
        </span>
        <span className="wallet-date">
          <span className="sr-only">Rewards balance </span>
          <span>
            {record.points === null ? "—" : formatPoints(record.points)}{" "}
            {record.unit && <Text value={record.unit} />}
          </span>
          {record.checked_on && <small>Checked {record.checked_on}</small>}
        </span>
        <span className="wallet-date">
          <span className="sr-only">Next rewards expiry </span>
          {record.next_expiry ? <time dateTime={record.next_expiry}>{record.next_expiry}</time> : "—"}
          {record.next_expiry && record.next_expiry < today && (
            <small className="wallet-date-notice">Check balance</small>
          )}
        </span>
        <span>
          <span className="sr-only">Benefits </span>
          {record.benefit_count}
        </span>
        <ChevronDown aria-hidden="true" className="wallet-chevron" />
      </summary>
      <div className="wallet-entry-body">
        {record.manage_url && (
          <a
            className="text-link wallet-manage-link"
            href={record.manage_url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            Open program website ↗
          </a>
        )}
        {record.notes && (
          <div className="wallet-notes">
            <h3>Notes</h3>
            <p>
              <Text value={record.notes} />
            </p>
          </div>
        )}
        <div className="wallet-actions">
          <a
            className="diary-button diary-button-secondary"
            href={`/wallet/benefits?${link}&filter=all`}
          >
            View benefits ({record.benefit_count})
          </a>
          <a className="diary-button diary-button-secondary" href={`/wallet/benefits/new?${link}`}>
            Add benefit
          </a>
          <a
            className="diary-button diary-button-secondary"
            href={`${MEMBERSHIPS}/${record.id}/edit?${editParams}`}
          >
            Edit membership
          </a>
          <form action={walletFormAction}>
            <input type="hidden" name="operation" value="delete-membership" />
            <input type="hidden" name="q" value={q} />
            {category.map(item => <input key={item} type="hidden" name="category" value={item} />)}
            <input type="hidden" name="page" value={page} />
            <Identity record={record} />
            <WalletSubmit membership deleting />
          </form>
        </div>
      </div>
    </details>
  );
}
