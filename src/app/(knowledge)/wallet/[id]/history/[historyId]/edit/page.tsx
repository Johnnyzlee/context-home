import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { WalletHistoryForm } from "@/components/wallet-history-ui";
import { WalletUnavailable } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { getSubscription, getSubscriptionHistoryRecord } from "@/lib/wallet";
import { WalletError, walletBack } from "@/lib/wallet-format";
import { quantLang } from "@/lib/quant-format";

export default async function EditHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; historyId: string }>;
  searchParams: Promise<{ back?: string; page?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id, historyId } = await params;
  const query = await searchParams;
  let subscription, record;
  try {
    subscription = await getSubscription(id);
    record = await getSubscriptionHistoryRecord(id, historyId);
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <WalletUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Edit history record")}
        description={tr("Keep past purchases, renewals and receipt emails together.")}
      />
      <h2 lang={quantLang(subscription.service)} dir="auto">
        {subscription.service}
      </h2>
      <section className="knowledge-card wallet-editor">
        <WalletHistoryForm
          subscriptionId={id}
          record={record}
          back={walletBack(query.back)}
          page={Number(query.page)}
        />
      </section>
    </div>
  );
}
