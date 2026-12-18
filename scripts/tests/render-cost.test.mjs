import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { sourceLoader } from "./load-source.mjs";

test("100 positions render under 25 companies without mounting per-row editors", async () => {
  const load = sourceLoader({
    "@/components/position-filter.css": {},
    "@/lib/auth-server": {
      requireSession: async (role) => assert.equal(role, "owner"),
    },
    "@/app/(knowledge)/career/quant/actions": {},
  });
  const Directory = load("src/components/company-directory.tsx").default;
  const companies = Array.from({ length: 25 }, (_, index) => ({
    id: "test-" + index,
    name: "Company " + index,
    description: "Legacy subtitle",
    positions: Array.from({ length: 4 }, (_, j) => ({
      id: "position-" + index + "-" + j,
      title: "Role " + j,
      locations: ["Example City"],
      track: "summer",
      start_year: 2027,
      status: "listed",
      apply_url: "https://example.org/apply",
      eligibility: "Example requirement",
      notes: "A short note",
    })),
    locations: [],
    roles: [],
    revision: 1,
    full_time: "Full-time",
    internship: "Internship",
    notes: "Notes",
    record: "Record",
  }));
  for (const root of [
    "/career/quant",
    "/career/crypto",
    "/career/ai",
    "/career/others",
  ]) {
    const tree = await Directory({
      searchParams: Promise.resolve({}),
      area: {
        root,
        title: "Test",
        actions: { formAction: async () => {}, submitAction: async () => ({}) },
        getPositions: async (filters) => {
          assert.deepEqual(filters.locations, []);
          assert.deepEqual(filters.tracks, []);
          return {
            companies,
            locations: [],
            page: 1,
            pages: 1,
            total: 100,
            groups: 25,
          };
        },
      },
    });
    const html = renderToStaticMarkup(tree);
    const count = (pattern) => html.match(pattern)?.length ?? 0;
    assert.match(html, /All positions/);
    assert.match(html, /All companies/);
    assert.doesNotMatch(html, /2027 internships/);
    assert.equal(count(/name="track"/g), 5);
    assert.equal(count(/class="position-group"/g), 25);
    assert.equal(count(/class="position-row"/g), 100);
    assert.equal(count(/Example City/g), 100);
    assert.equal(count(/2027 · Summer internship/g), 100);
    assert.equal(count(/href="https:\/\/example.org\/apply"/g), 100);
    assert.equal(count(/Example requirement/g), 100);
    assert.equal(count(/Legacy subtitle/g), 0);
    assert.equal(count(/<dialog\b/g), 1);
    assert.equal(count(/<form\b/g), 2);
  }
});

test("position selections survive pagination and the company return link", async () => {
  const load = sourceLoader({
    "@/components/position-filter.css": {},
    "@/lib/auth-server": {
      requireSession: async (role) => assert.equal(role, "owner"),
    },
    "@/app/(knowledge)/career/quant/actions": {},
  });
  const Directory = load("src/components/company-directory.tsx").default;
  const root = "/career/others";
  const tree = await Directory({
    searchParams: Promise.resolve({
      view: "target",
      q: "sample",
      page: "2",
      location: ["New York", "Paris", "Paris"],
      track: ["intern", "summer", "bad"],
    }),
    area: {
      root,
      title: "Others",
      actions: { formAction: async () => {}, submitAction: async () => ({}) },
      getPositions: async (filters) => {
        assert.deepEqual(filters, {
          q: "sample",
          page: 2,
          locations: ["New York", "Paris"],
          tracks: ["intern", "summer"],
        });
        return {
          companies: [{ id: "sample", name: "Example", positions: [] }],
          locations: ["New York", "Paris", "London"],
          page: 2,
          pages: 3,
          total: 51,
          groups: 51,
        };
      },
    },
  });
  const html = renderToStaticMarkup(tree).replaceAll("&amp;", "&");
  const filtered =
    root +
    "?q=sample&location=New+York&location=Paris&track=intern&track=summer";
  assert.equal(html.match(/type="checkbox"[^>]+checked=""/g)?.length, 4);
  assert.ok(html.includes('href="' + filtered + '&page=3"'));
  assert.ok(
    html.includes(
      'href="' +
        root +
        "/sample?back=" +
        encodeURIComponent(filtered + "&page=2") +
        '"',
    ),
  );
});
