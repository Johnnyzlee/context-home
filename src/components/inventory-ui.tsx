import "server-only";
import { randomUUID } from "node:crypto";
import { ChevronDown, MapPin, Package, Pencil } from "lucide-react";
import { PageHeading } from "@/components/knowledge-ui";
import { InventoryForm } from "@/components/inventory-form";
import { inventoryPath, limits, viewQuery, type InventoryView } from "@/lib/inventory-format";
import type { InventoryItem } from "@/lib/inventory";
import { quantLang } from "@/lib/quant-format";

export function InventoryUnavailable() {
  return (
    <section className="knowledge-card wallet-empty">
      <h1>Inventory unavailable</h1>
      <p>Storage could not be reached. Please try again later.</p>
    </section>
  );
}

function Context({ item, view, operation }: {
  item?: InventoryItem; view: InventoryView; operation: "create" | "edit" | "delete";
}) {
  return (
    <>
      <input type="hidden" name="operation" value={operation} />
      <input type="hidden" name="id" value={item?.id ?? randomUUID()} />
      {item && <input type="hidden" name="revision" value={item.revision} />}
      <input type="hidden" name="filters" value={viewQuery(view).toString()} />
    </>
  );
}

export function InventoryEditor({ item, view, categories, locations, another }: {
  item?: InventoryItem; view: InventoryView; categories: string[]; locations: string[]; another?: boolean;
}) {
  const mode = item ? "edit" : "create";
  const back = inventoryPath(view) + (item ? "#item-" + item.id : "");
  return (
    <div className="wallet-page inventory-page">
      <PageHeading title={item ? "Edit item" : "Add item"}
        description="Only the item name is required. Leave unknown details blank." />
      <section className="knowledge-card wallet-editor">
        <InventoryForm mode={mode} cancel={<a className="text-link" href={back}>{another ? "Back to inventory" : "Cancel"}</a>}>
          <Context item={item} view={view} operation={mode} />
          {another && <p className="inventory-success" role="status">Item saved. Ready for the next one.</p>}
          <div className="wallet-form-grid">
            <label className="diary-field">
              <span>Item name *</span>
              <input name="name" required pattern=".*\S.*" title="Enter an item name." autoFocus={another}
                maxLength={limits.name} defaultValue={item?.name} dir="auto" />
            </label>
            <label className="diary-field">
              <span>Category</span>
              <input name="category" list="inventory-categories" maxLength={limits.category}
                placeholder="Choose or type a category" defaultValue={item?.category} dir="auto" />
              <datalist id="inventory-categories">
                {categories.map(value => <option key={value} value={value} />)}
              </datalist>
            </label>
            <label className="diary-field">
              <span>Brand</span>
              <input name="brand" maxLength={limits.brand} defaultValue={item?.brand} dir="auto" />
            </label>
            <label className="diary-field">
              <span>Model</span>
              <input name="model" maxLength={limits.model} defaultValue={item?.model} dir="auto" />
            </label>
          </div>
          <label className="diary-field">
            <span>Location</span>
            <input name="location" list="inventory-locations" maxLength={limits.location}
              placeholder="Place, room or shelf" defaultValue={item?.location} dir="auto" />
            <datalist id="inventory-locations">
              {locations.map(value => <option key={value} value={value} />)}
            </datalist>
          </label>
          <label className="diary-field">
            <span>Specifications</span>
            <textarea name="specifications" rows={3} maxLength={limits.specifications}
              placeholder="Size, configuration, connections or other details" defaultValue={item?.specifications} dir="auto" />
          </label>
          <label className="diary-field">
            <span>Notes</span>
            <textarea name="notes" rows={3} maxLength={limits.notes} defaultValue={item?.notes} dir="auto" />
          </label>
        </InventoryForm>
      </section>
    </div>
  );
}

function Text({ value }: { value: string }) {
  return <span dir="auto" lang={quantLang(value)}>{value || "—"}</span>;
}

export function InventoryRow({ item, view, open }: { item: InventoryItem; view: InventoryView; open: boolean }) {
  return (
    <details className="wallet-entry" id={"item-" + item.id} open={open}>
      <summary className="wallet-row inventory-row">
        <span className="inventory-identity">
          <Package size={17} aria-hidden="true" />
          <span className="wallet-service">
            <strong><Text value={item.name} /></strong>
            <small>{item.category ? <Text value={item.category} /> : <em>Uncategorized</em>}</small>
          </span>
        </span>
        <span className="wallet-date">
          {item.brand && <small><span className="sr-only">Brand </span><Text value={item.brand} /></small>}
          <span><span className="sr-only">Model </span><Text value={item.model} /></span>
        </span>
        <span className="inventory-location">
          <MapPin size={15} aria-hidden="true" />
          <span className="sr-only">Location </span><Text value={item.location} />
        </span>
        <ChevronDown className="wallet-chevron" aria-hidden="true" />
      </summary>
      <div className="wallet-entry-body">
        {item.specifications && <div className="wallet-notes">
          <h3>Specifications</h3><p><Text value={item.specifications} /></p>
        </div>}
        {item.notes && <div className="wallet-notes">
          <h3>Notes</h3><p><Text value={item.notes} /></p>
        </div>}
        <div className="wallet-actions">
          <a className="diary-button diary-button-secondary" href={inventoryPath(view, "/inventory/" + item.id + "/edit")}>
            <Pencil size={14} aria-hidden="true" /> Edit item
          </a>
          <InventoryForm mode="delete">
            <Context item={item} view={view} operation="delete" />
          </InventoryForm>
        </div>
      </div>
    </details>
  );
}
