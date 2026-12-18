import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { PageHeading } from "@/components/knowledge-ui";
import { benefitAccountGroups, BenefitForm } from "@/components/wallet-cards-ui";
import { getBenefitAccounts } from "@/lib/wallet-benefits";
import { benefitAssociation } from "@/lib/wallet-benefit-format";

export default async function NewBenefitPage({
  searchParams,
}: {
  searchParams: Promise<{ association?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { association } = await searchParams;
  try {
    benefitAssociation(association);
  } catch {
    notFound();
  }
  let options;
  try {
    options = await getBenefitAccounts();
  } catch {
    return <p>{tr("Benefits & Offers unavailable. Try again shortly.")}</p>;
  }
  if (
    association &&
    !benefitAccountGroups(options).some(({ kind, items }) =>
      items.some((item) => association === `${kind}:${item.id}`),
    )
  )
    notFound();
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Add benefit")}
        description={tr("Record the offer or standing feature, with an optional account link.")}
      />
      <section className="knowledge-card wallet-editor">
        <BenefitForm options={options} association={association} />
      </section>
    </div>
  );
}
