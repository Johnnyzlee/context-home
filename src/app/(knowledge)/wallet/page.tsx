import { getTranslations } from "@/lib/i18n/server";
import { PageHeading } from "@/components/knowledge-ui";
import { SubscriptionEntry, WalletUnavailable } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { getSubscriptions, getSubscriptionHistoryPreviews } from "@/lib/wallet";
import { walletBack } from "@/lib/wallet-format";

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  let data;
  let history;
  try {
    data = await getSubscriptions({ q, page: requested });
    history = await getSubscriptionHistoryPreviews(data.subscriptions.map((record) => record.id));
  } catch {
    return (
      <div className="wallet-page">
        <PageHeading
          title={tr("Subscriptions")}
          description={tr("Keep plans, prices, and renewal dates up to date.")}
        />
        <WalletUnavailable />
      </div>
    );
  }
  const pageHref = (page: number) =>
    walletBack(`/wallet?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page) })}`);
  const back = pageHref(data.page);
  const today = dateKeyInHongKong(new Date());
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Subscriptions")}
        description={tr("Keep plans, prices, and renewal dates up to date.")}
        actions={
          <a
            className="diary-button diary-button-primary"
            href={`/wallet/new?back=${encodeURIComponent(back)}`}
          >
            {tr("Add subscription")}
          </a>
        }
      />
      {params.error ? (
        <p className="diary-inline-error" role="alert">
          {tr(
            "The change could not be saved. Check your inputs or refresh a stale record before trying again.",
          )}
        </p>
      ) : null}
      <form method="get" action="/wallet" className="wallet-search">
        <label className="diary-field">
          <span>{tr("Search subscriptions")}</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={200}
            placeholder={tr("Service, plan, or account")}
          />
        </label>
        <button className="diary-button diary-button-secondary" type="submit">
          {tr("Search")}
        </button>
        {q ? (
          <a className="text-link" href="/wallet">
            {tr("Clear")}
          </a>
        ) : null}
      </form>
      {data.subscriptions.length ? (
        <div className="wallet-list">
          <div className="wallet-row wallet-list-heading" aria-hidden="true">
            <span>{tr("Service / Plan")}</span>
            <span>{tr("Price")}</span>
            <span>{tr("Auto-renew")}</span>
            <span>{tr("Next billing / Ends on")}</span>
            <span />
          </div>
          {data.subscriptions.map((record) => (
            <SubscriptionEntry
              key={record.id}
              record={record}
              back={back}
              today={today}
              history={history.filter((item) => item.subscription_id === record.id)}
            />
          ))}
        </div>
      ) : (
        <section className="knowledge-card wallet-empty">
          <h3>{q ? tr("No matching subscriptions") : tr("No subscriptions yet")}</h3>
          <p>
            {q
              ? tr("Try a different service, plan, or account.")
              : tr("Add your first subscription to keep its details and next date together.")}
          </p>
        </section>
      )}
      {data.pages > 1 ? (
        <nav className="quant-pagination" aria-label={tr("Subscriptions pagination")}>
          {data.page > 1 ? <a href={pageHref(data.page - 1)}>{tr("← Previous")}</a> : <span />}
          <span>
            {tr("Page")} {data.page} {tr("of")} {data.pages}
          </span>
          {data.page < data.pages ? <a href={pageHref(data.page + 1)}>{tr("Next →")}</a> : <span />}
        </nav>
      ) : null}
    </div>
  );
}
