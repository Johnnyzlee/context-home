import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { CardNote } from "@/components/wallet-card-note";
import {
  CardDelete,
  BillEntry,
  RepaymentAccess,
  CardsUnavailable,
  CardsPagination,
  CARDS,
} from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
import { getCard, getCardRepayments } from "@/lib/wallet-cards";
import { cardMoney } from "@/lib/wallet-card-format";
import { WalletError } from "@/lib/wallet-format";
import { dateKeyInHongKong } from "@/lib/calendar";
export default async function CardBillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; billId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireSession("owner");
  const { id, billId } = await params,
    q = await searchParams;
  let card, bill, data;
  try {
    [card, data] = await Promise.all([getCard(id), getCardRepayments(id, billId, Number(q.page))]);
    bill = data.bill;
  } catch (error) {
    if (
      error instanceof WalletError &&
      ["invalid-input", "not-found"].includes(error.code)
    )
      notFound();
    return <CardsUnavailable />;
  }
  const root = `${CARDS}/${id}`;
  return (
    <div className="wallet-page cards-page">
      <a className="text-link" href={`${root}?view=bills`}>
        ← Credit account bills
      </a>
      <PageHeading title={`${bill.bill_month} bill`} description={card.name} />
      <BillEntry bill={bill} today={dateKeyInHongKong(new Date())} showRemaining />
      {bill.notes ? (
        <section className="knowledge-card cards-entry">
          <h2>Notes</h2>
          <p>
            <CardNote value={bill.notes} />
          </p>
        </section>
      ) : null}
      <div className="wallet-actions">
        <a
          className="text-link"
          href={`${root}/edit?kind=bill&record=${bill.id}`}
        >
          Edit bill
        </a>
        <CardDelete kind="bill" card={card} record={bill} />
      </div>
      <RepaymentAccess card={card} />
      <div className="cards-entry-heading">
        <h2>Repayments</h2>
        {bill.currency ? (
          <a
            className="diary-button diary-button-primary"
            href={`${root}/edit?kind=repayment&bill=${bill.id}`}
          >
            Add repayment
          </a>
        ) : null}
      </div>
      <p className="diary-field-help">
        Amounts reflect your recorded payments, not bank-confirmed settlement.
        Editing or deleting a repayment recalculates this bill only.
      </p>
      {!bill.currency ? (
        <p>
          Record this bill&apos;s amount and currency before adding repayments.
        </p>
      ) : null}
      {data.records.map((record) => (
        <article
          key={record.id}
          id={`repayment-${record.id}`}
          className="knowledge-card cards-entry"
        >
          <div className="cards-entry-heading">
            <h3>{record.paid_on}</h3>
            <strong>{cardMoney(record.amount, bill.currency)}</strong>
          </div>
          {record.notes ? (
            <p>
              <CardNote value={record.notes} />
            </p>
          ) : null}
          <div className="wallet-actions">
            <a
              className="text-link"
              href={`${root}/edit?kind=repayment&bill=${bill.id}&record=${record.id}`}
            >
              Edit repayment
            </a>
            <CardDelete
              kind="repayment"
              card={card}
              bill={bill}
              record={record}
            />
          </div>
        </article>
      ))}
      {!data.records.length ? <p>No repayments recorded.</p> : null}
      <CardsPagination {...data} base={`${root}/bills/${bill.id}`} />
    </div>
  );
}
