import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { WalletHistoryForm } from "@/components/wallet-history-ui";
import { WalletUnavailable } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { getSubscription } from "@/lib/wallet";
import { WalletError, walletBack } from "@/lib/wallet-format";
import { quantLang } from "@/lib/quant-format";

export default async function NewHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params;
  const { back } = await searchParams;
  let subscription;
  try {
    subscription = await getSubscription(id);
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <WalletUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Add history record")}
        description={tr("Keep past purchases, renewals and receipt emails together.")}
      />
      <h2 lang={quantLang(subscription.service)} dir="auto">
        {subscription.service}
      </h2>
      <section className="knowledge-card wallet-editor">
        <WalletHistoryForm subscriptionId={id} back={walletBack(back)} />
      </section>
    </div>
  );
}
