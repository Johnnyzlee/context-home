"use server";

import { requireSession } from "@/lib/auth-server";
import { deleteItem, saveItem } from "@/lib/inventory";
import { InventoryError, inventoryPath, inventoryView } from "@/lib/inventory-format";

export async function submitInventory(data: FormData) {
  await requireSession("owner");
  try {
    const params = new URLSearchParams(String(data.get("filters") ?? ""));
    const view = inventoryView({
      q: params.get("q") ?? "", category: params.getAll("category"), page: params.get("page") ?? "",
    });
    if (data.get("operation") === "delete") {
      await deleteItem(data);
      return { location: inventoryPath(view) };
    }
    const id = await saveItem(data);
    const another = data.get("operation") === "create" && data.get("another") === "yes";
    return { location: another ? inventoryPath(view, "/inventory/new", id)
      : inventoryPath(view, "/inventory", id) + "#item-" + id };
  } catch (error) {
    if (!(error instanceof InventoryError)) throw error;
    return { error: error.code };
  }
}
