import "server-only";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import {
  InventoryError, itemFields, itemId, itemRevision, type InventoryView,
} from "@/lib/inventory-format";

export type InventoryItem = ReturnType<typeof itemFields> & { id: string; revision: number };
const columns = "id, name, category, brand, model, location, specifications, notes, revision";
const order = "lower(name), id";
const pageSize = 25;

async function query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new InventoryError("unavailable");
  try {
    return await neon(connection).query(sql, values) as T[];
  } catch {
    throw new InventoryError("unavailable");
  }
}

export async function inventorySuggestions() {
  await requireSession("owner");
  const [row] = await query<{ categories: string[]; locations: string[] }>(`
    SELECT ARRAY(SELECT min(category) FROM inventory_items WHERE category <> ''
                 GROUP BY lower(category) ORDER BY lower(category)) AS categories,
           ARRAY(SELECT min(location) FROM inventory_items WHERE location <> ''
                 GROUP BY lower(location) ORDER BY lower(location)) AS locations`);
  return row;
}

export async function inventoryList(view: InventoryView, saved?: string) {
  await requireSession("owner");
  const terms = view.q.split(/\s+/).filter(Boolean);
  const values = [terms, view.categories];
  const where = `NOT EXISTS (
    SELECT FROM unnest($1::text[]) term
    WHERE strpos(lower(concat_ws(' ', name, category, brand, model, location, specifications, notes)), lower(term)) = 0
  ) AND (cardinality($2::text[]) = 0 OR lower(category) IN (SELECT lower(c) FROM unnest($2::text[]) c))`;
  // Locate a saved item within the current filters, even after a rename.
  const [stats] = await query<{ total: number; position: number | null }>(
    `SELECT count(*)::int AS total, max(position) FILTER (WHERE id = $3::uuid)::int AS position FROM
       (SELECT id, row_number() OVER (ORDER BY ${order}) AS position
        FROM inventory_items WHERE ${where}) ranked`,
    [...values, saved ? itemId(saved) : null],
  );
  const pages = Math.max(1, Math.ceil(stats.total / pageSize));
  const page = stats.position ? Math.ceil(stats.position / pageSize) : Math.min(view.page, pages);
  const items = stats.total ? await query<InventoryItem>(
    `SELECT ${columns} FROM inventory_items WHERE ${where}
     ORDER BY ${order} LIMIT ${pageSize} OFFSET $3`,
    [...values, (page - 1) * pageSize],
  ) : [];
  return { items, page, pages, total: stats.total, found: !!stats.position };
}

export async function inventoryItem(id: string) {
  await requireSession("owner");
  const [item] = await query<InventoryItem>(
    `SELECT ${columns} FROM inventory_items WHERE id = $1::uuid`, [itemId(id)],
  );
  return item;
}

export async function saveItem(data: FormData) {
  await requireSession("owner");
  const id = itemId(data.get("id"));
  const fields = itemFields(data);
  const values = [id, fields.name, fields.category, fields.brand, fields.model,
    fields.location, fields.specifications, fields.notes];
  const category = "coalesce((SELECT min(category) FROM inventory_items WHERE lower(category)=lower($3)), $3)";
  // A new form keeps one UUID across retries. Replaying it can never overwrite an item.
  const create = data.get("operation") === "create";
  if (!create && data.get("operation") !== "edit") throw new InventoryError("invalid");
  const [saved] = create
    ? await query<{ id: string }>(
        `INSERT INTO inventory_items (id,name,category,brand,model,location,specifications,notes)
         VALUES ($1,$2,${category},$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING RETURNING id`, values,
      )
    : await query<{ id: string }>(
        `UPDATE inventory_items SET name=$2,category=${category},brand=$4,model=$5,location=$6,
         specifications=$7,notes=$8,revision=revision+1,updated_at=now()
         WHERE id=$1 AND revision=$9 RETURNING id`, [...values, itemRevision(data.get("revision"))],
      );
  if (!saved) throw new InventoryError("conflict");
  return saved.id;
}

export async function deleteItem(data: FormData) {
  await requireSession("owner");
  if (data.get("confirm_delete") !== "yes") throw new InventoryError("invalid");
  const [deleted] = await query<{ id: string }>(
    "DELETE FROM inventory_items WHERE id=$1 AND revision=$2 RETURNING id",
    [itemId(data.get("id")), itemRevision(data.get("revision"))],
  );
  if (!deleted) throw new InventoryError("conflict");
}
