import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { WalletHistoryEntry } from "@/components/wallet-history-ui";
import { WalletUnavailable } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { getSubscriptionHistory } from "@/lib/wallet";
import { WalletError, walletBack, walletHistoryPath } from "@/lib/wallet-format";
import { quantLang } from "@/lib/quant-format";

export default async function SubscriptionHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string; page?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params;
  const query = await searchParams;
  const back = walletBack(query.back);
  let subscription, history;
  try {
    history = await getSubscriptionHistory(id, Number(query.page));
    subscription = history.subscription;
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <WalletUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Subscription history")}
        description={tr("Past purchases, renewals and receipt emails.")}
        actions={
          <a
            className="diary-button diary-button-primary"
            href={`/wallet/${id}/history/new?${new URLSearchParams({ back })}`}
          >
            {tr("Add record")}
          </a>
        }
      />
      <div className="wallet-history-heading">
        <h2 lang={quantLang(subscription.service)} dir="auto">
          {subscription.service}
        </h2>
        <a className="text-link" href={`${back}#subscription-${id}`}>
          {tr("Back to subscriptions")}
        </a>
      </div>
      {history.records.length ? (
        <section className="knowledge-card wallet-history-list" aria-label={tr("History records")}>
          <h3 className="sr-only">{tr("Records")}</h3>
          {history.records.map((record) => (
            <WalletHistoryEntry key={record.id} record={record} back={back} page={history.page} />
          ))}
        </section>
      ) : (
        <section className="knowledge-card wallet-empty">
          <h3>{tr("No history yet")}</h3>
          <p>{tr("Add a past purchase or renewal. Current subscription details stay separate.")}</p>
        </section>
      )}
      {history.pages > 1 ? (
        <nav className="quant-pagination" aria-label={tr("History pagination")}>
          {history.page > 1 ? (
            <a href={walletHistoryPath(id, back, history.page - 1)}>{tr("← Previous")}</a>
          ) : (
            <span />
          )}
          <span>
            {tr("Page")} {history.page} {tr("of")} {history.pages}
          </span>
          {history.page < history.pages ? (
            <a href={walletHistoryPath(id, back, history.page + 1)}>{tr("Next →")}</a>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
