import { Plus, SlidersHorizontal } from "lucide-react";
import { PageHeading } from "@/components/knowledge-ui";
import { benefitAccountGroups, BenefitEntry, BenefitFilters, CardsPagination, BENEFITS } from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
import { getCardBenefits } from "@/lib/wallet-cards";
import { getBenefitAccounts } from "@/lib/wallet-benefits";
import { benefitViews, isBenefitView } from "@/lib/wallet-benefit-format";
import { WalletDayRefresh } from "@/components/wallet-card-feedback";
import { WalletFilter } from "@/components/wallet-filter";
import { dateKeyInHongKong } from "@/lib/calendar";
import { multiple, single, type BillQuery } from "@/components/wallet-bill-views";

export default async function BenefitsPage({ searchParams }: { searchParams: Promise<BillQuery> }) {
  await requireSession("owner");
  const raw = await searchParams;
  const p = Object.fromEntries(Object.entries(raw).map(([key,value])=>[key,single(value)]));
  const filter = p.filter && isBenefitView(p.filter) ? p.filter : "active";
  const selected = multiple(raw.association).filter(Boolean);
  if (!selected.length && p.card) selected.push(`credit:${p.card}`);
  const associations = [...new Set(selected.map(value => value.toLowerCase()))];
  const q = (p.q ?? "").slice(0,200), today = dateKeyInHongKong(new Date());
  let data, options;
  try {
    [data,options] = await Promise.all([
      getCardBenefits({associations,q,filter,today,page:Number(p.page)}),getBenefitAccounts(),
    ]);
  } catch {
    return <section className="knowledge-card"><h1>Benefits &amp; Offers unavailable</h1><p>Check the filters or try again shortly.</p><a href={BENEFITS}>Reset filters</a></section>;
  }
  const groups = benefitAccountGroups(options).map(({ kind, label, items }) => ({
    kind, label, options: items.map(item => ({ value: `${kind}:${item.id}`, label: item.name })),
  }));
  const available = new Set(groups.flatMap(group => group.options.map(item => item.value)));
  // Keep old links visibly filtered even after an account has been deleted.
  for (const value of associations) {
    if (available.has(value)) continue;
    const group = groups.find(item => item.kind === value.split(":")[0]);
    group?.options.push({ value, label: "Unavailable account" });
  }
  const params = new URLSearchParams({ q });
  for (const value of associations) params.append("association", value);
  const base = `${BENEFITS}?${params}`;
  const association = associations.length === 1 && available.has(associations[0]) ? associations[0] : "";
  return <div className="wallet-page cards-page benefits-page">
    <WalletDayRefresh />
    <PageHeading
      title="Benefits & Offers"
      description="Based on saved dates and registration. Check the terms before using an offer."
      actions={
        <a className="diary-button diary-button-primary" href={`${BENEFITS}/new?${new URLSearchParams({ association })}`} aria-label="Add benefit">
          <Plus size={16} aria-hidden="true" /><span>Add benefit</span>
        </a>
      }
    />
    <BenefitFilters base={base} filter={filter} counts={data.counts} />
    <div className="benefit-toolbar">
      <h2 className="benefit-results">{benefitViews[filter]} <span>{data.total}</span></h2>
      <details className="benefit-search" open={Boolean(q || associations.length)}>
        <summary><SlidersHorizontal size={15} aria-hidden="true" /> Search &amp; filters</summary>
        <form method="get" className="cards-bill-filters">
          <input type="hidden" name="filter" value={filter} />
          <label className="diary-field"><span>Search benefits</span><input name="q" type="search" defaultValue={q} maxLength={200} placeholder="Name, brand, store or account" /></label>
          <WalletFilter name="association" groups={groups} selected={associations} />
          <button className="diary-button diary-button-secondary" type="submit">Apply filters</button>
          <a className="text-link" href={BENEFITS}>Clear filters</a>
        </form>
      </details>
    </div>
    {p.error ? <p className="diary-inline-error" role="alert">The change could not be saved. Open the editor and check the fields.</p> : null}
    {data.records.map(record=><BenefitEntry key={record.id} record={record} today={today} />)}
    {!data.records.length ? (
      <section className="knowledge-card wallet-empty">
        <h2>No matching benefits</h2>
        {filter === "ready" ? (
          <p>Check registration under Active. Only registered offers and those requiring no registration appear here.</p>
        ) : null}
        <a className="text-link" href={`${BENEFITS}?filter=all`}>Show all benefits</a>
      </section>
    ) : null}
    <CardsPagination {...data} base={`${base}&filter=${filter}`} />
  </div>;
}
