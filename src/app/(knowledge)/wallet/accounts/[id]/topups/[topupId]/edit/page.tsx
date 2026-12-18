import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { TopupForm, AccountsUnavailable } from "@/components/wallet-accounts-ui";
import { requireSession } from "@/lib/auth-server";
import { getAccount, getTopup } from "@/lib/wallet-accounts";
import { WalletError } from "@/lib/wallet-format";
import { accountBack } from "@/lib/wallet-account-format";
import { quantLang } from "@/lib/quant-format";
export default async function TopupEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; topupId: string }>;
  searchParams: Promise<{ back?: string; page?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id, topupId } = await params;
  const query = await searchParams;
  let account, record;
  try {
    account = await getAccount(id);
    record = await getTopup(id, topupId);
  } catch (error) {
    if (error instanceof WalletError && ["not-found", "invalid-input"].includes(error.code)) notFound();
    return <AccountsUnavailable />;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Edit record")}
        description={tr("Add one account record with its details and optional receipt.")}
      />
      <h2 lang={quantLang(account.name)} dir="auto">
        {account.name}
      </h2>
      <section className="knowledge-card wallet-editor">
        <TopupForm
          account={account}
          record={record}
          back={accountBack(query.back)}
          page={Number(query.page)}
        />
      </section>
    </div>
  );
}
