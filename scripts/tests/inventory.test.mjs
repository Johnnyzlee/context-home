import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import parser from "next/dist/compiled/node-html-parser/index.js";
import { sourceLoader } from "./load-source.mjs";

const format = sourceLoader()("src/lib/inventory-format.ts");
const id = "11111111-1111-4111-8111-111111111111";

test("Inventory accepts only a name, trims labels and preserves multiline plain text", () => {
  const data = new FormData();
  for (const name of ["", "  ", "a".repeat(161), "test\nname"]) {
    data.set("name", name);
    assert.throws(() => format.itemFields(data), { code: "invalid" });
  }
  data.set("name", " Check ");
  assert.deepEqual(format.itemFields(data), {
    name: "Check", category: "", model: "", brand: "", location: "", specifications: "", notes: "",
  });
  data.set("specifications", "a\r\nb");
  data.set("category", " Test ");
  assert.equal(format.itemFields(data).specifications, "a\nb");
  assert.equal(format.itemFields(data).category, "Test");
  for (const [key, limit] of Object.entries(format.limits)) {
    data.set(key, "x".repeat(limit + 1));
    assert.throws(() => format.itemFields(data), { code: "invalid" });
    data.set(key, "ok");
  }
  for (const value of ["", "1.0", "-1", "0", "1e2", "2147483648", null]) {
    assert.throws(() => format.itemRevision(value), { code: "invalid" });
  }
  assert.throws(() => format.itemId("bad"), { code: "invalid" });
});

test("All Inventory routes, actions and operations independently guard Owner access", async () => {
  const load = sourceLoader({
    "@/lib/auth-server": { requireSession: async role => {
      assert.equal(role, "owner");
      throw new Error("owner-required");
    } },
  });
  const operations = [
    ...Object.values(load("src/lib/inventory.ts")),
    load("src/app/(knowledge)/inventory/actions.ts").submitInventory,
    ...["", "new/", "[id]/edit/"].map(path => load("src/app/(knowledge)/inventory/" + path + "page.tsx").default),
  ];
  for (const operation of operations) await assert.rejects(operation({}), /owner-required/);
});

test("Inventory keeps uncategorized separate, escapes content and carries filters through links", async () => {
  const load = sourceLoader({
    "@/lib/auth-server": { requireSession: async role => assert.equal(role, "owner") },
    "@/lib/inventory": {
      inventorySuggestions: async () => ({ categories: ["Tools", "A & B"], locations: [] }),
      inventoryList: async () => ({
        items: [{ id, name: "Check", revision: 1, category: "", model: "", location: "", notes: "<script>check</script>" }],
        page: 2, pages: 3, total: 55,
      }),
    },
  });
  const page = load("src/app/(knowledge)/inventory/page.tsx").default;
  const searchParams = { q: "USB & desk", category: [" tools ", "Tools", "", "A & B"], page: "2" };
  const html = renderToStaticMarkup(await page({ searchParams }));
  assert.ok(html.includes("&lt;script&gt;check&lt;/script&gt;"));
  const doc = parser.parse(html);
  assert.equal(doc.querySelectorAll("input[checked]").length, 3);
  const links = doc.querySelectorAll("a");
  assert.equal(links.length, 5);
  for (const link of links) {
    const href = link.getAttribute("href");
    if (href === "/inventory") continue;
    const params = new URL(href, "https://example.invalid").searchParams;
    assert.deepEqual(params.getAll("category"), ["Tools", "", "A & B"]);
    assert.equal(params.get("q"), searchParams.q);
  }
});
