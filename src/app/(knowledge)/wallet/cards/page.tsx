import { getTranslations } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import {
  MonthPicker,
  BillSearchFilters,
  billFilterQuery,
  billFilterUrl,
  single,
  type BillQuery,
} from "@/components/wallet-bill-views";
import { selectedBillMonth } from "@/lib/wallet-bill-view";
import { PageHeading } from "@/components/knowledge-ui";
import {
  CardsUnavailable,
  CardRepaymentTable,
  BillHistoryTable,
  CardsPagination,
  CARDS,
} from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
import { getCards, getCardBills, getCardBillSummaries, getCardBillFilterOptions } from "@/lib/wallet-cards";
import { dateKeyInHongKong } from "@/lib/calendar";
export default async function CardsPage({ searchParams }: { searchParams: Promise<BillQuery> }) {
  const tr = await getTranslations();
  await requireSession("owner");
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, single(value)]));
  if (params.view === "benefits")
    redirect(
      `/wallet/benefits?${new URLSearchParams({ filter: params.filter || "active", page: params.page || "1" })}`,
    );
  const view = ["bills"].includes(params.view ?? "") ? params.view! : "cards";
  const filters = billFilterQuery(raw);
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "",
    today = dateKeyInHongKong(new Date());
  let cardData, billData, summaries, options;
  let month: string;
  try {
    month = selectedBillMonth(today, params.year, params.month);
  } catch {
    month = selectedBillMonth(today);
  }
  try {
    if (view === "bills") {
      [billData, options] = await Promise.all([
        getCardBills({ page: Number(params.page), ...filters, today }),
        getCardBillFilterOptions(),
      ]);
    } else {
      cardData = await getCards({ q, page: Number(params.page) });
      summaries = await getCardBillSummaries(
        cardData.records.map((card) => card.id),
        month,
      );
    }
  } catch {
    return <CardsUnavailable />;
  }
  let content;
  {
    if (view === "bills") {
      const data = billData!;
      content = (
        <>
          <BillSearchFilters base={CARDS} filters={filters} options={options!} />
          <BillHistoryTable bills={data.records} today={today} />
          <CardsPagination {...data} base={billFilterUrl(CARDS, filters)} />
        </>
      );
    } else {
      const data = cardData!;
      content = (
        <>
          <MonthPicker base={CARDS} month={month} q={q} />
          <p className="diary-field-help">
            {tr("Bills for")} {month}
            {tr(". A dash means no bill has been recorded for this month.")}
          </p>
          {data.records.length ? (
            <CardRepaymentTable cards={data.records} bills={summaries!} today={today} month={month} />
          ) : null}
          {!data.records.length ? (
            <section className="knowledge-card wallet-empty">
              <h2>{q ? tr("No matching credit accounts") : tr("No credit accounts yet")}</h2>
              <p>
                {q
                  ? tr("Try another name, bank or last four digits.")
                  : tr("Add a credit account to keep bills and repayment records together.")}
              </p>
            </section>
          ) : null}
          <CardsPagination
            {...data}
            base={`${CARDS}?${new URLSearchParams({ q, year: month.slice(0, 4), month: month.slice(5) })}`}
          />
        </>
      );
    }
  }
  return (
    <div className="wallet-page cards-page">
      <PageHeading
        title={tr("Credit")}
        description={tr("Credit accounts, bills and repayments.")}
        actions={
          <a className="diary-button diary-button-primary" href={`${CARDS}/new`}>
            {tr("Add credit account")}
          </a>
        }
      />
      <nav className="cards-filter" aria-label={tr("Credit views")}>
        {Object.entries({
          cards: tr("My credit accounts"),
          bills: tr("Bills & Repayments"),
        }).map(([key, label]) => (
          <a key={key} href={`${CARDS}?view=${key}`} aria-current={view === key ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
      {params.error ? (
        <p className="diary-inline-error" role="alert">
          {tr("The change could not be saved. Open the editor and check the fields.")}
        </p>
      ) : null}
      {content}
    </div>
  );
}
