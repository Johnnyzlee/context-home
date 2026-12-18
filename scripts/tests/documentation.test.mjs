import assert from "node:assert/strict";
import { statSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

const root = fileURLToPath(new URL("../../", import.meta.url));
const parser = unified().use(remarkParse).use(remarkGfm);

function readGuide(file) {
  const source = readFileSync(resolve(root, file), "utf8");
  const links = new Set();
  const images = new Set();
  const examples = [];

  function visit(node) {
    if (node.type === "link" || node.type === "definition") links.add(node.url);
    if (node.type === "code") examples.push(node.value.replaceAll("npm run demo:zh", "npm run demo"));
    if (node.type === "image") images.add(node.url);
    if (node.type === "html") {
      for (const [, src] of node.value.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) images.add(src);
    }
    node.children?.forEach(visit);
  }
  visit(parser.parse(source));

  for (const url of [...links, ...images]) {
    const path = url.split("#")[0];
    if (!path || /^[a-z]+:/i.test(path)) continue;
    const target = resolve(root, dirname(file), decodeURIComponent(path));
    assert.ok(statSync(target, { throwIfNoEntry: false })?.isFile(), `${file} links to missing ${url}`);
  }
  for (const url of images) {
    if (url.endsWith(".png")) assert.equal(url.endsWith(".zh-CN.png"), file.endsWith(".zh-CN.md"), url);
  }
  return { links, examples, images: [...images].map((url) => url.replace(".zh-CN.", ".")).sort() };
}

for (const name of ["README", "docs/tour", "docs/agent-api", "docs/setup"]) {
  test(`${name} links both languages and shares working examples and illustrations`, () => {
    const en = readGuide(name + ".md");
    const zh = readGuide(name + ".zh-CN.md");
    const page = name.split("/").at(-1);
    assert.ok(en.links.has(page + ".zh-CN.md"));
    assert.ok(zh.links.has(page + ".md"));
    assert.deepEqual(zh.examples, en.examples);
    assert.deepEqual(zh.images, en.images);
  });
}
