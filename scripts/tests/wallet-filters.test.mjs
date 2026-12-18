import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import parser from "next/dist/compiled/node-html-parser/index.js";
import { sourceLoader } from "./load-source.mjs";

const card = "11111111-1111-4111-8111-111111111111";
const program = "22222222-2222-4222-8222-222222222222";
const results = { page: 2, pages: 3, records: [] };

async function renderList(module, searchParams, overrides) {
  const load = sourceLoader({
    "@/lib/auth-server": { requireSession: async role => assert.equal(role, "owner") },
    "@/components/wallet-card-feedback": { WalletDayRefresh: () => null },
    ...overrides,
  });
  const page = load(`src/app/(knowledge)/wallet/${module}/page.tsx`).default;
  return parser.parse(renderToStaticMarkup(await page({ searchParams: Promise.resolve(searchParams) })));
}

function query(anchor) {
  return new URL(anchor.getAttribute("href"), "https://example.invalid").searchParams;
}

test("benefit tabs and pagination keep mixed accounts without preselecting an arbitrary link", async () => {
  const association = ["credit:" + card, "membership:" + program];
  const render = params => renderList("benefits", params, {
    "@/lib/wallet-benefits": { getBenefitAccounts: async () => ({
      cards: [{ id: card, name: "Sample credit" }], accounts: [],
      memberships: [{ id: program, name: "Sample program" }],
    }) },
    "@/lib/wallet-cards": { getCardBenefits: async () => ({
      ...results, total: 45,
      counts: { expiring: 23, registration: 4, ready: 12, active: 42, permanent: 3, limited: 39, ended: 3, all: 45 },
    }) },
  });
  const list = await render({ association, q: "A & B", filter: "all" });
  assert.equal(list.querySelectorAll('input[name=association][checked]').length, 2);
  const links = list.querySelectorAll(".benefit-quick a, .cards-filter a, .quant-pagination a");
  assert.equal(links.length, 10);
  assert.deepEqual(list.querySelectorAll(".benefit-quick strong").map(el => el.text), ["23", "4", "12"]);
  for (const filter of ["expiring", "registration", "ready"]) {
    const view = await render({ association, filter, page: "2" });
    assert.equal(query(view.querySelector(".benefit-quick a[aria-current]")).get("filter"), filter);
    assert.equal(view.querySelector("input[name=filter]").getAttribute("value"), filter);
    assert.equal(query(view.querySelector(".quant-pagination a")).get("filter"), filter);
    assert.equal(query(view.querySelector(".benefit-quick a")).has("page"), false);
  }
  for (const link of links) {
    assert.deepEqual(query(link).getAll("association"), association);
    assert.equal(query(link).get("q"), "A & B");
  }
  const preset = doc => query(doc.querySelector('a[href*="/benefits/new"]')).get("association");
  assert.ok(!preset(list));
  assert.equal(preset(await render({ card })), association[0]);
  assert.equal(preset(await render({ association: association[1] })), association[1]);
});

test("membership pagination keeps multiple categories, deduplicating case variants", async () => {
  const categories = ["Travel", "Food & delivery"];
  const list = await renderList("memberships", {
    category: ["travel", ...categories], q: "sample", page: "2",
  }, {
    "@/lib/wallet-memberships": {
      getMemberships: async () => results,
      getMembershipCategories: async () => categories,
    },
  });
  assert.equal(list.querySelectorAll('input[name=category][checked]').length, 2);
  const links = list.querySelectorAll(".quant-pagination a");
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.deepEqual(query(link).getAll("category"), categories);
    assert.equal(query(link).get("q"), "sample");
  }
});
