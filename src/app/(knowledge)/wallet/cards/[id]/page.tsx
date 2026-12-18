import { acceptsCardBills } from "@/lib/wallet-billing-cycle";
import { MonthPicker, BillSearchFilters, billFilterQuery, billFilterUrl, single, type BillQuery } from "@/components/wallet-bill-views";
import { selectedBillMonth } from "@/lib/wallet-bill-view";
import { notFound, redirect } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import {
  CardText,
  CardsUnavailable,
  CardDelete,
  RepaymentAccess,
  BillEntry,
  BillHistoryTable,
  CardsPagination,
  CARDS,
} from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
import {
  getCard,
  getCardBills,
  getCardBillSummaries,
  getCardBillFilterOptions,
  type WalletCard,
} from "@/lib/wallet-cards";
import { cardTypes, cardRegions } from "@/lib/wallet-card-format";
import { WalletError } from "@/lib/wallet-format";
import { dateKeyInHongKong } from "@/lib/calendar";
export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BillQuery>;
}) {
  await requireSession("owner");
  const { id } = await params,
    raw = await searchParams;
  const query = Object.fromEntries(Object.entries(raw).map(([key,value]) => [key,single(value)]));
  const today = dateKeyInHongKong(new Date());
  if (query.view === "benefits") redirect(`/wallet/benefits?${new URLSearchParams({card:id,filter:query.filter || "active",page:query.page || "1"})}`);
  const view = ["bills"].includes(query.view ?? "")
    ? query.view!
    : "overview";
  const filters = { ...billFilterQuery(raw), cardIds: [] };
  let month: string;
  try { month = selectedBillMonth(today, query.year, query.month); } catch { month = selectedBillMonth(today); }
  let card: WalletCard;
  let billData, pendingData, options;
  try {
    card = await getCard(id);
    if (view === "bills") {
      [billData, options] = await Promise.all([getCardBills({ cardId: id, page: Number(query.page), ...filters, today }), getCardBillFilterOptions()]);
    }
    else pendingData = await getCardBillSummaries([id], month);
  } catch (error) {
    if (
      error instanceof WalletError &&
      ["invalid-input", "not-found"].includes(error.code)
    )
      notFound();
    return <CardsUnavailable />;
  }
  let content;
  {
    if (view === "bills") {
      const data = billData!;
      content = (
        <>
          <div className="cards-entry-heading">
            <h2>Bills & Repayments</h2>
            {acceptsCardBills(card.card_type) ? (
              <a
                className="diary-button diary-button-primary"
                href={`${CARDS}/${id}/edit?kind=bill`}
              >
                Add bill
              </a>
            ) : null}
          </div>
          <BillSearchFilters base={`${CARDS}/${id}`} filters={filters} options={options!} scoped />
          <RepaymentAccess card={card} />
          <BillHistoryTable bills={data.records} today={today} />
          <CardsPagination {...data} base={billFilterUrl(`${CARDS}/${id}`,filters)} />
        </>
      );
    } else {
      const pending = pendingData!;
      content = (
        <>
          {acceptsCardBills(card.card_type) ? (
            <section className="cards-section">
              <div className="cards-entry-heading">
                <h2>Bills · {month}</h2>
                <a
                  className="diary-button diary-button-secondary"
                  href={`${CARDS}/${id}/edit?kind=bill`}
                >
                  Add bill
                </a>
              </div>
              <MonthPicker base={`${CARDS}/${id}`} month={month} />
              {pending.map((bill) => (
                <BillEntry key={bill.id} bill={bill} today={today} />
              ))}
              {!pending.length ? (
                <p>— No bill recorded for this month.</p>
              ) : null}
              {(pending[0]?.summary_total ?? 0) > pending.length ? <a className="text-link" href={`${CARDS}/${id}?view=bills&month=${month}`}>View all bills for {month} →</a> : null}
              <a className="text-link" href={`${CARDS}/${id}?view=bills`}>
                Bill history →
              </a>
            </section>
          ) : null}
          <section className="cards-detail-info">
            <RepaymentAccess card={card} />
            <details className="cards-details">
            <summary>Account details & notes</summary>
            <dl className="cards-meta">
              <div>
                <dt>Bank / Issuer</dt>
                <dd>
                  <CardText value={card.issuer} />
                </dd>
              </div>
              <div>
                <dt>Last four digits</dt>
                <dd>
                  {card.last_four ? `•••• ${card.last_four}` : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Region</dt>
                <dd>{cardRegions[card.region]}</dd>
              </div>
              <div>
                <dt>Account type</dt>
                <dd>{cardTypes[card.card_type]}</dd>
              </div>
              <div>
                <dt>Default currency</dt>
                <dd>{card.currency ?? "Not recorded"}</dd>
              </div>
              <div><dt>Spending cycle</dt><dd>{card.period_start_day !== null && card.period_end_day !== null ? `Day ${card.period_start_day} of bill month – day ${card.period_end_day} of ${card.period_end_month_offset === 0 ? "bill month" : "following month"}` : "Not recorded"}</dd></div>
              <div><dt>Statement month</dt><dd>{card.statement_month_offset === null ? "Not recorded" : ["Bill month", "Following month", "Two months after bill month"][card.statement_month_offset]}</dd></div>
              <div>
                <dt>Usual statement day</dt>
                <dd>
                  {card.usual_statement_day
                    ? `Day ${card.usual_statement_day}`
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Usual repayment day</dt>
                <dd>
                  {card.usual_due_day
                    ? `Day ${card.usual_due_day} · ${card.due_month_offset === null ? "Reference only" : ["Bill month", "Following month", "Two months after bill month"][card.due_month_offset]}`
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{card.status === "active" ? "Active" : "Inactive"}</dd>
              </div>
            </dl>
            {card.notes ? (
              <>
                <h3>Notes</h3>
                <p>
                  <CardText value={card.notes} />
                </p>
              </>
            ) : null}
            <div className="wallet-actions">
              <a className="text-link" href={`${CARDS}/${id}/edit`}>
                Edit credit account
              </a>
              <CardDelete kind="card" card={card} record={card} />
            </div>
            </details>
          </section>
          <section className="cards-benefits-footer">
            <h2>Benefits & Offers</h2>
            <div className="wallet-actions">
              <a className="text-link" href={`/wallet/benefits?card=${id}`}>
                View benefits →
              </a>
              <a
                className="text-link"
                href={`/wallet/benefits/new?association=credit:${id}`}
              >
                Add benefit
              </a>
            </div>
          </section>
        </>
      );
    }
  }
  return (
    <div className="wallet-page cards-page">
      <a className="text-link" href={CARDS}>
        ← Credit
      </a>
      <PageHeading
        title={card.name}
        description={[card.issuer, card.last_four ? `•••• ${card.last_four}` : "", cardTypes[card.card_type], card.currency].filter(Boolean).join(" · ")}
        actions={<a className="diary-button diary-button-secondary" href={`${CARDS}/${id}/edit`}>Edit credit account</a>}
      />
      <nav className="cards-filter" aria-label="Credit account sections">
        {Object.entries({
          overview: "Overview",
          bills: "Bills & Repayments",
        }).map(([key, label]) => (
          <a
            key={key}
            href={`${CARDS}/${id}?view=${key}`}
            aria-current={view === key ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      {content}
    </div>
  );
}
