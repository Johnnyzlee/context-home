import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript");
export function sourceLoader(overrides = {}) {
  const cache = new Map();
  function load(relative) {
    const filename = path.join(root, relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const loaded = { exports: {} };
    cache.set(filename, loaded);
    const code = ts.transpileModule(readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const localRequire = (specifier) => {
      if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
      if (specifier === "@/lib/i18n/server" || specifier === "@/lib/i18n/client") {
        const tr = load("src/lib/i18n/messages.ts").translations();
        return { useTranslations: () => tr, getTranslations: async () => tr };
      }
      if (specifier === "server-only") return {};
      if (specifier.startsWith("@/")) {
        const source = `src/${specifier.slice(2)}.ts`;
        return load(existsSync(path.join(root, source)) ? source : source + "x");
      }
      if (specifier.endsWith(".json")) return require(path.resolve(path.dirname(filename), specifier));
      return require(specifier);
    };
    new Function("require", "module", "exports", code)(localRequire, loaded, loaded.exports);
    return loaded.exports;
  }
  return load;
}
