import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { sourceLoader } from "./load-source.mjs";

const load = sourceLoader();
const { planningLanguage, planningRuns } = load("src/lib/planning-language.ts");
const { PlanningText } = load("src/components/planning-text.tsx");
const render = (value, fallback) =>
  renderToStaticMarkup(createElement(PlanningText, { fallback }, value));

test("planning fields use their own text before a legacy hint", () => {
  assert.equal(render("English", "zh-CN"), '<span lang="en">English</span>');
  assert.equal(render("中文", "en"), '<span lang="zh-CN">中文</span>');
  assert.equal(planningLanguage("09:30 · 🗓️ 会议"), "zh-CN");
  assert.equal(planningLanguage("2026-12-10"), "en");
  assert.equal(planningLanguage("123", "zh-CN"), "zh-CN");
  assert.equal(planningLanguage("𠀀"), "zh-CN");
});

test("mixed planning text keeps exact characters, inline language boundaries and inert markup", () => {
  assert.equal(render("会议 Zoom 见"), '<span lang="zh-CN">会议 <span lang="en">Zoom </span>见</span>');
  assert.equal(render("Test中文"), '<span lang="en">Test<span lang="zh-CN">中文</span></span>');
  for (const value of ["", "Room A 教室 3", "测试 A&B\nRésumé ✨", "2026🙂中文abc中文", "e\u0301：甲 <sample>"]) {
    const runs = planningRuns(value);
    assert.equal(runs.map((run) => run.value).join(""), value);
    assert.equal(runs[0].lang, planningLanguage(value));
    assert.ok(runs.every((run) => !(/[a-z]/i.test(run.value) && /\p{Script=Han}/u.test(run.value))));
    assert.doesNotMatch(render(value), /<sample>/);
  }
});

test("Schedule assigns Chinese and English independently from dates, links and controls", () => {
  const { ScheduleEntryCard } = load("src/components/schedule-entry.tsx");
  const html = renderToStaticMarkup(createElement(ScheduleEntryCard, {
    entry: {
      id: "lang-check", date: "2026-12-10", title: "测试", location: "Room A",
      kind: "one-off", revision: 1, estimate: "", noteFormat: "plain",
      note: "Meeting 会议", tags: ["personal"], customTags: ["访谈"], language: "zh-CN",
      links: [{ label: "入口", href: "https://example.org/" }],
    },
  }));
  assert.ok(html.includes(render("测试")));
  assert.ok(html.includes(render("Room A")));
  assert.ok(html.includes(render("Meeting 会议")));
  assert.ok(html.includes(render("入口")));
  assert.ok(html.includes(render("Personal")));
  assert.ok(html.includes(render("访谈")));
  assert.doesNotMatch(html, /class="schedule-details" lang=/);
});
