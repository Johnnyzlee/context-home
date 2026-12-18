import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testModules } from "./isolated-schema.mjs";

const form = fields => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

export async function checkInventory(a, b) {
  const load = testModules(a);
  const inventory = load("src/lib/inventory.ts");
  const second = testModules(b)("src/lib/inventory.ts");
  const { submitInventory } = load("src/app/(knowledge)/inventory/actions.ts");
  const { inventoryView } = load("src/lib/inventory-format.ts");
  const list = (params, id) => inventory.inventoryList(inventoryView(params), id);
  const id = randomUUID();
  const input = { id, operation: "create", name: "Inventory check" };
  assert.deepEqual(await inventory.inventorySuggestions(), { categories: [], locations: [] });
  const results = await Promise.allSettled([inventory.saveItem(form(input)), second.saveItem(form(input))]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, "conflict");
  const blank = await inventory.inventoryItem(id);
  assert.equal(blank.name, input.name);
  for (const field of ["brand", "model", "location", "category", "specifications", "notes"]) {
    assert.equal(blank[field], "");
  }
  const detail = {
    ...input, id: randomUUID(), brand: "Sample", model: "X%_900",
    category: "  Audio  ", location: "Room 4", specifications: "Line one\nHDMI", notes: "<b>test</b>",
    another: "yes", filters: "q=hdmi&category=Audio&category=&page=2",
  };
  const result = await submitInventory(form(detail));
  assert.equal(result.location, "/inventory/new?" + detail.filters + "&saved=" + detail.id);
  await inventory.saveItem(form({ ...input, id: randomUUID(), category: "audio" }));
  assert.deepEqual(await inventory.inventorySuggestions(), { categories: ["Audio"], locations: ["Room 4"] });
  assert.equal((await list({ category: "" })).total, 1);
  assert.equal((await list({ category: "AUDIO" })).total, 2);
  assert.equal((await list({ category: ["audio", ""] })).total, 3);
  assert.equal((await list({ q: "room HDMI %_ sAmple", category: ["Audio", ""] })).total, 1);
  assert.equal((await list({ q: "room HDMI %_ sAmple", category: "" })).total, 0);
  await a.query(`INSERT INTO inventory_items (id, name, category)
    SELECT gen_random_uuid(), 'A inventory check ' || n, 'Tools' FROM generate_series(1, 26) n`);
  const filtered = { category: ["tools", "Audio"], q: "inventory check" };
  assert.equal((await list(filtered)).items.length, 25);
  const located = await list(filtered, detail.id);
  assert.equal(located.page, 2);
  assert.equal(located.items.length, 3);
  assert.ok(located.items.some(item => item.id === detail.id));
  const edit = { ...detail, operation: "edit", name: "00 changed", revision: "1" };
  assert.equal((await submitInventory(form(edit))).location,
    "/inventory?" + detail.filters + "&saved=" + detail.id + "#item-" + detail.id);
  assert.equal((await list({ category: ["tools", "Audio"] }, detail.id)).page, 1);
  assert.equal((await list(filtered, detail.id)).found, false);
  assert.equal((await inventory.inventoryItem(detail.id)).specifications, detail.specifications);
  assert.deepEqual(await submitInventory(form(edit)), { error: "conflict" });
  const remove = { ...edit, operation: "delete" };
  assert.deepEqual(await submitInventory(form(remove)), { error: "invalid" });
  remove.confirm_delete = "yes";
  assert.deepEqual(await submitInventory(form(remove)), { error: "conflict" });
  assert.deepEqual(await submitInventory(form({ ...remove, revision: "2" })),
    { location: "/inventory?" + detail.filters });
  assert.equal(await inventory.inventoryItem(detail.id), undefined);
  assert.deepEqual((await inventory.inventorySuggestions()).locations, []);
  console.log("Passed: isolated Inventory lifecycle, retries, filters, pagination and optimistic revision checks.");
}
