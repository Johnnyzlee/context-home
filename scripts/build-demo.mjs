import { build } from "esbuild";
import { mkdir, readFile, writeFile, rename, mkdtemp, rm } from "node:fs/promises";
import { basename, resolve } from "node:path";

const folder = resolve("out");
await mkdir(folder, { recursive: true });
const temp = await mkdtemp(resolve(folder, ".browser-"));
try {
  const result = await build({
    entryPoints: ["demo/app.tsx"],
    bundle: true,
    outdir: temp,
    entryNames: "[name]-[hash]",
    minify: true,
    metafile: true,
    jsx: "automatic",
    target: ["es2020"],
    legalComments: "none",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  // Fail closed if a future import pulls private site code or new packages into Pages.
  const shared = new Set([
    "src/content/demo-seed.ts",
    "src/content/demo.zh-CN.json",
    "src/lib/agents/policy.ts",
    "src/lib/schedule-format.ts",
  ]);
  for (const file of Object.keys(result.metafile.inputs)) {
    if (!shared.has(file) && !/^(demo\/|node_modules\/(react|react-dom|scheduler|lucide-react)\/)/.test(file))
      throw Error("Unexpected input to the public demo: " + file);
  }
  const outputs = Object.keys(result.metafile.outputs).map((file) => basename(file));
  if (outputs.length !== 2) throw Error("Expected one script and one stylesheet");
  let html = await readFile("demo/index.html", "utf8");
  for (const extension of ["css", "js"]) {
    const name = outputs.find((file) => file.endsWith("." + extension));
    if (!name) throw Error("Demo asset missing");
    html = html.replace("app." + extension, name);
  }
  const notices = await Promise.all(
    ["react", "react-dom", "scheduler", "lucide-react"].map(
      async (name) => name + "\n\n" + (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
    ),
  );
  await writeFile(resolve(temp, "index.html"), html);
  await writeFile(resolve(temp, "notices.txt"), notices.join("\n\n"));
  await writeFile(resolve(temp, ".nojekyll"), "");
  await writeFile(resolve(temp, "home.svg"), await readFile("docs/images/home.svg"));
  await rm(resolve(folder, "demo"), { recursive: true, force: true });
  await rename(temp, resolve(folder, "demo"));
  console.log("Browser demo ready in out/demo", outputs);
} finally {
  await rm(temp, { recursive: true, force: true });
}
