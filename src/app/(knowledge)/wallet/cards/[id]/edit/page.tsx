import { getTranslations } from "@/lib/i18n/server";
import { acceptsCardBills } from "@/lib/wallet-billing-cycle";
import { notFound, redirect } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { CardForm, BillForm, RepaymentForm, CardsUnavailable } from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
import { getCard, getCardBill, getCardBenefit, getCardRepayment } from "@/lib/wallet-cards";
import { WalletError } from "@/lib/wallet-format";
export default async function EditCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ kind?: string; record?: string; bill?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params,
    q = await searchParams;
  const kind = q.kind ?? "card";
  if (!["card", "bill", "benefit", "repayment"].includes(kind)) notFound();
  let card, bill, repayment;
  try {
    card = await getCard(id);
    if (kind === "bill") {
      if (!acceptsCardBills(card.card_type)) throw new WalletError("invalid-input");
      bill = q.record ? await getCardBill(id, q.record) : undefined;
    } else if (kind === "benefit" && q.record) await getCardBenefit(id, q.record);
    else if (kind === "repayment") {
      bill = await getCardBill(id, q.bill ?? "");
      if (!bill.currency) throw new WalletError("invalid-input");
      repayment = q.record ? await getCardRepayment(id, bill.id, q.record) : undefined;
    }
  } catch (error) {
    if (error instanceof WalletError && ["invalid-input", "not-found"].includes(error.code)) notFound();
    return <CardsUnavailable />;
  }
  if (kind === "benefit")
    redirect(
      q.record ? `/wallet/benefits/${q.record}/edit` : `/wallet/benefits/new?association=credit:${id}`,
    );
  const title = kind === "card" ? tr("Edit credit account") : `${q.record ? tr("Edit") : tr("Add")} ${kind}`;
  return (
    <div className="wallet-page">
      <PageHeading
        title={title}
        description={tr(
          "Save the details you know. Keep sensitive banking information out of this workspace.",
        )}
      />
      <section className="knowledge-card wallet-editor">
        {kind === "card" ? (
          <CardForm record={card} />
        ) : kind === "bill" ? (
          <BillForm card={card} record={bill} />
        ) : (
          <RepaymentForm card={card} bill={bill!} record={repayment} />
        )}
      </section>
    </div>
  );
}
