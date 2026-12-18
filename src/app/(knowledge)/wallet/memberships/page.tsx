import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { MembershipEntry, MembershipsUnavailable } from "@/components/wallet-memberships-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { WalletError } from "@/lib/wallet-format";
import { WalletFilter } from "@/components/wallet-filter";
import { MEMBERSHIPS, membershipCategories, membershipPath } from "@/lib/wallet-membership-format";
import { getMembership, getMemberships, getMembershipCategories } from "@/lib/wallet-memberships";

export default async function MembershipsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; id?: string; category?: string | string[] }>;
}) {
  await requireSession("owner");
  const params = await searchParams;
  const id = typeof params.id === "string" ? params.id : "";
  const q = !id && typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  let selected: string[];
  const today = dateKeyInHongKong(new Date());
  let data, categories;
  try {
    selected = id ? [] : membershipCategories(params.category);
    [data, categories] = await Promise.all([
      id
        ? getMembership(id).then((record) => ({ records: [record], page: 1, pages: 1 }))
        : getMemberships(q, Number(params.page), selected),
      getMembershipCategories(),
    ]);
  } catch (error) {
    if (error instanceof WalletError && ["invalid-input", "not-found"].includes(error.code)) notFound();
    return <MembershipsUnavailable />;
  }
  const { records, page, pages } = data;
  const available = membershipCategories([...categories, ...selected]);
  const labels = new Map(available.map(item => [item.toLowerCase(), item]));
  selected = selected.map(item => labels.get(item.toLowerCase()) ?? item);
  const filtered = q || selected.length > 0 || id;
  return (
    <div className="wallet-page">
      <PageHeading
        title="Membership"
        description="Track loyalty accounts, reward balances and linked offers across programs. Update balances manually."
        actions={
          <a className="diary-button diary-button-primary" href={`${MEMBERSHIPS}/new`}>
            Add membership
          </a>
        }
      />
      <form method="get" action={MEMBERSHIPS} className="wallet-search">
        <label className="diary-field">
          <span>Search memberships</span>
          <input
            type="search"
            name="q"
            maxLength={200}
            defaultValue={q}
            placeholder="Program, account, tier or unit"
          />
        </label>
        {available.length > 0 && (
          <WalletFilter
            name="category"
            groups={[{ label: "Categories", options: available.map(label => ({ label, value: label })) }]}
            selected={selected}
          />
        )}
        <button className="diary-button diary-button-secondary" type="submit">
          Search
        </button>
        {filtered && (
          <a className="text-link" href={MEMBERSHIPS}>
            All memberships
          </a>
        )}
      </form>
      {records.length ? (
        <div className="wallet-list">
          <div className="wallet-row wallet-membership-row wallet-list-heading" aria-hidden="true">
            <span>Program</span>
            <span>Tier</span>
            <span>Rewards balance</span>
            <span>Next expiry</span>
            <span>Benefits</span>
            <span />
          </div>
          {records.map((record) => (
            <MembershipEntry
              key={record.id}
              record={record}
              q={q}
              category={selected}
              page={page}
              open={!!id}
              today={today}
            />
          ))}
        </div>
      ) : (
        <section className="knowledge-card wallet-empty">
          <h2>{filtered ? "No matching memberships" : "No memberships yet"}</h2>
          <p>
            {filtered
              ? "Try another search or clear the category filter."
              : "Add a loyalty program, then open its row to link offers or update your points."}
          </p>
        </section>
      )}
      {pages > 1 && (
        <nav className="quant-pagination" aria-label="Membership pages">
          {page > 1 ? <a href={membershipPath(q, page - 1, selected)}>← Previous</a> : <span />}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? <a href={membershipPath(q, page + 1, selected)}>Next →</a> : <span />}
        </nav>
      )}
    </div>
  );
}
