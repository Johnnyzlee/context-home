import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { AccountForm, AccountsUnavailable } from "@/components/wallet-accounts-ui";
import { requireSession } from "@/lib/auth-server";
import { getAccount } from "@/lib/wallet-accounts";
import { WalletError } from "@/lib/wallet-format";
import { accountBack } from "@/lib/wallet-account-format";
export default async function EditAccountPage({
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
    record = await getAccount(id);
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <AccountsUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Edit account")}
        description={tr("Update account details and your last confirmed balance.")}
      />
      <section className="knowledge-card wallet-editor">
        <AccountForm record={record} back={accountBack(back)} />
      </section>
    </div>
  );
}
