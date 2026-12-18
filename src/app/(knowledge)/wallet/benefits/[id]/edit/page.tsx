import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { PageHeading } from "@/components/knowledge-ui";
import { BenefitForm } from "@/components/wallet-cards-ui";
import { getBenefit, getBenefitAccounts } from "@/lib/wallet-benefits";
import { WalletError } from "@/lib/wallet-format";

export default async function EditBenefitPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params;
  let record, options;
  try {
    [record, options] = await Promise.all([getBenefit(id), getBenefitAccounts()]);
  } catch (error) {
    if (error instanceof WalletError && ["invalid-input", "not-found"].includes(error.code)) notFound();
    return <p>{tr("Benefits & Offers unavailable. Try again shortly.")}</p>;
  }
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Edit benefit")}
        description={tr("Update the offer or standing feature and its optional account link.")}
      />
      <section className="knowledge-card wallet-editor">
        <BenefitForm record={record} options={options} />
      </section>
    </div>
  );
}
