import { getTranslations } from "@/lib/i18n/server";
import { PageHeading } from "@/components/knowledge-ui";
import { AccountEntry, AccountsUnavailable } from "@/components/wallet-accounts-ui";
import { requireSession } from "@/lib/auth-server";
import { getAccounts, getTopupPreviews } from "@/lib/wallet-accounts";
import { accountBack } from "@/lib/wallet-account-format";
export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; error?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  let data, topups;
  try {
    data = await getAccounts({ q, page: Number(params.page) });
    topups = await getTopupPreviews(data.accounts.map((a) => a.id));
  } catch {
    return <AccountsUnavailable />;
  }
  const href = (page: number) =>
    accountBack(`/wallet/accounts?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page) })}`);
  const back = href(data.page);
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Balances")}
        description={tr("Keep balances and account records together.")}
        actions={
          <a
            className="diary-button diary-button-primary"
            href={`/wallet/accounts/new?${new URLSearchParams({ back })}`}
          >
            {tr("Add account")}
          </a>
        }
      />
      <p className="diary-field-help">
        {tr(
          "Balances reflect your last confirmation. Spending and provider balances are not synced automatically.",
        )}
      </p>
      {params.error ? (
        <p className="diary-inline-error" role="alert">
          {tr("The change could not be saved. Review your inputs or refresh a stale record.")}
        </p>
      ) : null}
      <form method="get" action="/wallet/accounts" className="wallet-search">
        <label className="diary-field">
          <span>{tr("Search accounts")}</span>
          <input
            type="search"
            name="q"
            maxLength={200}
            defaultValue={q}
            placeholder={tr("Name or account number")}
          />
        </label>
        <button className="diary-button diary-button-secondary" type="submit">
          {tr("Search")}
        </button>
        {q ? (
          <a className="text-link" href="/wallet/accounts">
            {tr("Clear")}
          </a>
        ) : null}
      </form>
      {data.accounts.length ? (
        <div className="wallet-list">
          <div className="wallet-row wallet-account-row wallet-list-heading" aria-hidden="true">
            <span>{tr("Name")}</span>
            <span>{tr("Balance")}</span>
            <span>{tr("Balance checked on")}</span>
            <span />
          </div>
          {data.accounts.map((record) => (
            <AccountEntry
              key={record.id}
              record={record}
              back={back}
              topups={topups.filter((t) => t.account_id === record.id)}
            />
          ))}
        </div>
      ) : (
        <section className="knowledge-card wallet-empty">
          <h2>{q ? tr("No matching accounts") : tr("No accounts yet")}</h2>
          <p>
            {q
              ? tr("Try another name or account number.")
              : tr("Add an account to track its balance and activity.")}
          </p>
        </section>
      )}
      {data.pages > 1 ? (
        <nav className="quant-pagination" aria-label={tr("Balances pagination")}>
          {data.page > 1 ? <a href={href(data.page - 1)}>{tr("← Previous")}</a> : <span />}
          <span>
            {tr("Page")} {data.page} {tr("of")} {data.pages}
          </span>
          {data.page < data.pages ? <a href={href(data.page + 1)}>{tr("Next →")}</a> : <span />}
        </nav>
      ) : null}
    </div>
  );
}
