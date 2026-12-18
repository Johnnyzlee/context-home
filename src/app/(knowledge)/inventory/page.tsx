import { notFound } from "next/navigation";
import { PackageOpen, Plus, Search } from "lucide-react";
import { InventoryRow, InventoryUnavailable } from "@/components/inventory-ui";
import { PageHeading } from "@/components/knowledge-ui";
import { WalletFilter } from "@/components/wallet-filter";
import { requireSession } from "@/lib/auth-server";
import { inventoryList, inventorySuggestions } from "@/lib/inventory";
import { InventoryError, inventoryPath, inventoryView, itemId } from "@/lib/inventory-format";

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  await requireSession("owner");
  const params = await searchParams;
  const filters = inventoryView(params);
  let data, suggestions, saved;
  try {
    saved = params.saved ? itemId(params.saved) : undefined;
    [data, suggestions] = await Promise.all([inventoryList(filters, saved), inventorySuggestions()]);
  } catch (error) {
    if (!(error instanceof InventoryError)) throw error;
    if (error.code === "invalid") notFound();
    return <InventoryUnavailable />;
  }
  const { items, page, pages, total } = data;
  // Preserve a selected category even after editing or deleting its last item.
  const labels = new Map([...filters.categories, ...suggestions.categories].map(c => [c.toLowerCase(), c]));
  labels.delete("");
  const options = [...labels.values()].map(value => ({ value, label: value }));
  options.push({ value: "", label: labels.has("uncategorized") ? "Uncategorized (blank)" : "Uncategorized" });
  const view = { ...filters, page, categories: filters.categories.map(c => labels.get(c.toLowerCase()) ?? "") };
  const filtered = !!view.q || view.categories.length > 0;

  return (
    <div className="wallet-page inventory-page">
      <PageHeading title="Inventory" description="Keep track of what you own and where it’s stored."
        actions={<a className="diary-button diary-button-primary" href={inventoryPath(view, "/inventory/new")}>
          <Plus aria-hidden="true" size={16} /> Add item
        </a>} />
      <form className="wallet-search" action="/inventory" method="get">
        <label className="diary-field">
          <span>Search items</span>
          <input name="q" type="search" maxLength={200} defaultValue={view.q} dir="auto"
            placeholder="Item, model, place or specs" />
        </label>
        <WalletFilter name="category" groups={[{ label: "Categories", options }]} selected={view.categories} />
        <button className="diary-button diary-button-secondary" type="submit">
          <Search size={15} aria-hidden="true" /> Search
        </button>
        {filtered && <a className="text-link" href="/inventory">Clear all</a>}
      </form>
      {saved && !data.found && (
        <p className="diary-field-help" role="status">
          The item is outside this view. <a className="text-link" href={inventoryPath(view, "/inventory/" + saved + "/edit")}>Edit item</a>
        </p>
      )}
      {items.length ? (
        <section className="wallet-list" aria-label="Inventory items">
          <div className="wallet-row inventory-row wallet-list-heading" aria-hidden="true">
            <span>Item ({total})</span><span>Brand &amp; model</span><span>Location</span><span />
          </div>
          {items.map(item => <InventoryRow key={item.id} item={item} view={view} open={saved === item.id} />)}
        </section>
      ) : (
        <section className="knowledge-card wallet-empty">
          <PackageOpen aria-hidden="true" size={26} />
          <h2>{filtered ? "No matching items" : "No items yet"}</h2>
          <p>{filtered ? "Try fewer words or clear the filters." : "Start with a name. You can add the details later."}</p>
        </section>
      )}
      {pages > 1 && (
        <nav className="quant-pagination" aria-label="Inventory pages">
          {page > 1 ? <a href={inventoryPath({ ...view, page: page - 1 })}>← Previous</a> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <a href={inventoryPath({ ...view, page: page + 1 })}>Next →</a> : <span />}
        </nav>
      )}
    </div>
  );
}
