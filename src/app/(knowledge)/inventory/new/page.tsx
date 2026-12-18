import { InventoryEditor } from "@/components/inventory-ui";
import { requireSession } from "@/lib/auth-server";
import { inventorySuggestions } from "@/lib/inventory";
import { InventoryError, inventoryView } from "@/lib/inventory-format";

export default async function NewItemPage({ searchParams }: PageProps<"/inventory/new">) {
  await requireSession("owner");
  const params = await searchParams;
  const suggestions = await inventorySuggestions().catch(error => {
    if (error instanceof InventoryError) return { categories: [], locations: [] };
    throw error;
  });
  return <InventoryEditor view={inventoryView(params)} {...suggestions} another={!!params.saved} />;
}
