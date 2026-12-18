import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { sourceLoader } from "./load-source.mjs";

test("position notes link named sources safely and keep addresses copyable", () => {
  const { PositionMarkdown } = sourceLoader()("src/components/position-markdown.tsx");
  const html = renderToStaticMarkup(PositionMarkdown({
    value: "### Team\n\n**Role**\n\n- [First](https://example.org/job)\n- [Next](https://example.org/faq)\n\ncontact@example.org\n\n[bad](javascript:alert) [secret](https://user:pass@example.org) [internal](/login) ![pixel](https://example.org/img) <script>bad()</script>",
  }));
  assert.match(html, /<strong>Role<\/strong>/);
  assert.match(html, /<ul>/);
  assert.match(html, /contact@example\.org/);
  assert.equal(html.match(/<a /g)?.length, 2);
  assert.equal(html.match(/rel="noopener noreferrer"/g)?.length, 2);
  assert.doesNotMatch(html, /<script|<img|javascript:|href="\/login|user:pass|mailto:/);
});

test("positions show requirements and application steps above collapsed responsibilities", () => {
  const { PositionRow } = sourceLoader({
    "@/app/(knowledge)/career/quant/actions": {},
    "@/components/quant-controls": {},
  })("src/components/research-position.tsx");
  const position = {
    id: "test", title: "Example role", status: "listed", track: "intern",
    locations: [], notes: "Review [reports](https://example.org/reports).",
    eligibility: "Six weeks", apply_method: "Submit a CV", checked_on: "2026-01-01",
    apply_url: "https://example.org/apply", source_url: "https://example.org/reports",
  };
  const render = overrides => renderToStaticMarkup(PositionRow({
    position: { ...position, ...overrides },
  }));
  const html = render({});
  assert.match(html, /Example role.*Internship.*Six weeks.*How to apply.*Submit a CV.*<details class="position-responsibilities"><summary>Responsibilities<\/summary>.*Review.*reports/);
  assert.doesNotMatch(html, /Year unconfirmed|Location unknown|Checked|Notes &amp; sources/);
  assert.equal(html.match(/href="https:\/\/example.org\/reports"/g)?.length, 1);
  for (const status of ["watch", "closed"]) {
    const inactive = render({ status, apply_method: "Recruitment has ended." });
    assert.doesNotMatch(inactive, /How to apply|>Apply /);
    assert.match(inactive, /Recruitment has ended/);
  }
  assert.doesNotMatch(render({ notes: "  ", about: " " }), /<details/);
  const about = "### Previous projects\n\n[Read more](https://example.org/reports)";
  const expanded = render({ notes: "", about });
  assert.match(expanded, /<details[^>]*><summary>About this role<\/summary>.*<h4>Previous projects/);
  assert.doesNotMatch(expanded, /Responsibilities|<details[^>]* open/);
  assert.equal(expanded.match(/href="https:\/\/example.org\/reports"/g)?.length, 1);
  assert.equal(render({ about }).match(/<details/g)?.length, 2);
  assert.match(render({ notes: "", apply_url: "" }), /href="https:\/\/example.org\/reports"/);
});
