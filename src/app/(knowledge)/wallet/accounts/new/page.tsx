import { getTranslations } from "@/lib/i18n/server";
import { PageHeading } from "@/components/knowledge-ui";
import { AccountForm } from "@/components/wallet-accounts-ui";
import { requireSession } from "@/lib/auth-server";
import { accountBack } from "@/lib/wallet-account-format";
export default async function NewAccountPage({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { back } = await searchParams;
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Add account")}
        description={tr("Record an account and its last confirmed balance.")}
      />
      <section className="knowledge-card wallet-editor">
        <AccountForm back={accountBack(back)} />
      </section>
    </div>
  );
}
