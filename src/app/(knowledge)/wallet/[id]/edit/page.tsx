import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { SubscriptionForm, WalletUnavailable } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { getSubscription } from "@/lib/wallet";
import { WalletError, walletBack } from "@/lib/wallet-format";

export default async function EditSubscriptionPage({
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
  let record;
  try {
    record = await getSubscription(id);
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <WalletUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Edit subscription")}
        description={tr("Changing auto-renew clears the date so you can confirm its new meaning.")}
      />
      <section className="knowledge-card wallet-editor">
        <SubscriptionForm record={record} back={walletBack(back)} />
      </section>
    </div>
  );
}
