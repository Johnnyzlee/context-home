import { notFound } from "next/navigation";
import { InventoryEditor, InventoryUnavailable } from "@/components/inventory-ui";
import { requireSession } from "@/lib/auth-server";
import { inventoryItem, inventorySuggestions } from "@/lib/inventory";
import { InventoryError, inventoryView } from "@/lib/inventory-format";

export default async function EditItemPage({ params, searchParams }: PageProps<"/inventory/[id]/edit">) {
  await requireSession("owner");
  const { id } = await params;
  const view = inventoryView(await searchParams);
  let item, suggestions;
  try {
    [item, suggestions] = await Promise.all([inventoryItem(id), inventorySuggestions()]);
  } catch (error) {
    if (!(error instanceof InventoryError)) throw error;
    if (error.code === "invalid") notFound();
    return <InventoryUnavailable />;
  }
  if (!item) notFound();
  return <InventoryEditor item={item} view={view} {...suggestions} />;
}
